// QuizSthal Supabase Edge Function: submit-quiz-attempt
// Computes quiz score 100% SERVER-SIDE from authoritative question banks.
// Never trusts client-submitted score, total, percentage, or passed flags.

import { createClient } from 'jsr:@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const RATE_WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 30;
const ipHits = new Map<string, number[]>();

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (ipHits.get(ip) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= MAX_REQUESTS_PER_WINDOW) {
    ipHits.set(ip, recent);
    return true;
  }
  recent.push(now);
  ipHits.set(ip, recent);
  return false;
}

interface StoredQuestion {
  id: string;
  topic?: string;
  prompt: string;
  choices: string[];
  correctIndex: number;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);

  const clientIp = req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for') || 'unknown';
  if (isRateLimited(clientIp)) {
    return jsonResponse({ error: 'Too many submissions. Please try again shortly.' }, 429);
  }

  let payload: Record<string, unknown>;
  try {
    payload = await req.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON payload' }, 400);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || Deno.env.get('SB_SECRET_KEY') || '';
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Server environment is not configured' }, 500);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Resolve authenticated student user_id if Bearer JWT is provided
  let authUserId: string | null = null;
  let profileName = '';
  let profileMobile = '';
  const authHeader = req.headers.get('authorization') || '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token && !token.startsWith('sb_publishable_')) {
      const { data: userData } = await adminClient.auth.getUser(token);
      if (userData?.user) {
        authUserId = userData.user.id;
        const { data: prof } = await adminClient
          .from('student_profiles')
          .select('full_name, mobile_number, account_status')
          .eq('id', authUserId)
          .maybeSingle();
        if (prof) {
          if (prof.account_status === 'suspended') {
            return jsonResponse({ error: 'Student account is suspended' }, 403);
          }
          profileName = String(prof.full_name || '');
          profileMobile = String(prof.mobile_number || '');
        }
      }
    }
  }

  const studentName = String(profileName || payload.student_name || '').trim();
  const mobileNumber = String(profileMobile || payload.mobile_number || '').trim();
  const quizId = String(payload.quiz_id ?? payload.course_id ?? '').trim().toLowerCase();
  const durationSeconds = Math.max(0, Math.round(Number(payload.duration_seconds ?? 0)));
  const submittedAnswers = Array.isArray(payload.answers) ? payload.answers : [];

  if (studentName.length < 1 || studentName.length > 120) {
    return jsonResponse({ error: 'student_name must be between 1 and 120 characters' }, 400);
  }
  if (!/^[0-9]{10}$/.test(mobileNumber)) {
    return jsonResponse({ error: 'mobile_number must be a 10-digit number' }, 400);
  }
  if (!quizId || !/^[a-z0-9_-]{1,64}$/.test(quizId)) {
    return jsonResponse({ error: 'Invalid quiz_id' }, 400);
  }

  // Load authoritative question bank from quizzes first, then course_banks
  let bankQuestions: StoredQuestion[] = [];
  let passPercent = 40;

  const { data: quizRow } = await adminClient
    .from('quizzes')
    .select('id, pass_percent, questions, is_published')
    .eq('id', quizId)
    .maybeSingle();

  if (quizRow && Array.isArray(quizRow.questions) && quizRow.questions.length > 0) {
    if (!quizRow.is_published) {
      return jsonResponse({ error: 'Quiz is currently unpublished' }, 403);
    }
    bankQuestions = quizRow.questions as StoredQuestion[];
    passPercent = Number(quizRow.pass_percent || 40);
  } else {
    const { data: bankRow } = await adminClient
      .from('course_banks')
      .select('questions')
      .eq('course_id', quizId)
      .maybeSingle();
    if (bankRow && Array.isArray(bankRow.questions)) {
      bankQuestions = bankRow.questions as StoredQuestion[];
    }
    const { data: settingsRow } = await adminClient
      .from('portal_settings')
      .select('settings')
      .eq('id', 'default')
      .maybeSingle();
    if (settingsRow?.settings?.passPercent) {
      passPercent = Number(settingsRow.settings.passPercent);
    }
  }

  if (bankQuestions.length === 0) {
    return jsonResponse({ error: 'Authoritative question bank not found for this quiz' }, 404);
  }

  // Build lookup map by id and prompt fallback so shuffled question subsets grade accurately
  const byId = new Map<string, StoredQuestion>();
  bankQuestions.forEach((q, idx) => {
    const qid = String(q.id || `q_${idx + 1}`);
    byId.set(qid, { ...q, id: qid });
  });

  const evaluatedItems = submittedAnswers.length > 0
    ? submittedAnswers.slice(0, 250).map((item: Record<string, unknown>, idx: number) => {
        const qid = String(item?.id ?? '');
        const authoritative = byId.get(qid) || bankQuestions[idx];
        if (!authoritative) return null;
        const rawSel = item?.selected;
        const selected = rawSel !== null && rawSel !== undefined && Number.isInteger(Number(rawSel)) && Number(rawSel) >= 0 && Number(rawSel) <= 3
          ? Number(rawSel)
          : null;
        return {
          id: authoritative.id,
          topic: String(authoritative.topic || 'General'),
          prompt: authoritative.prompt,
          choices: authoritative.choices,
          selected,
          correctIndex: Number(authoritative.correctIndex),
          marked: Boolean(item?.marked),
        };
      }).filter((x): x is NonNullable<typeof x> => x !== null)
    : [];

  if (evaluatedItems.length === 0) {
    return jsonResponse({ error: 'Submitted answers payload is empty or invalid' }, 400);
  }

  let score = 0;
  for (const item of evaluatedItems) {
    if (item.selected === item.correctIndex) score += 1;
  }
  const total = evaluatedItems.length;
  const percentage = Number(((score / total) * 100).toFixed(2));
  const passed = percentage >= passPercent;

  const { data, error } = await adminClient
    .from('quiz_attempts')
    .insert({
      user_id: authUserId,
      quiz_id: quizId,
      student_name: studentName,
      mobile_number: mobileNumber,
      course_id: quizId,
      score,
      total,
      percentage,
      passed,
      duration_seconds: durationSeconds,
      server_verified: true,
      answer_review: evaluatedItems,
    })
    .select('id, user_id, quiz_id, student_name, course_id, score, total, percentage, passed, duration_seconds, server_verified, submitted_at, answer_review')
    .single();

  if (error) {
    return jsonResponse({ error: 'Failed to persist quiz attempt', details: error.message.slice(0, 200) }, 502);
  }

  return jsonResponse({ ok: true, attempt: data }, 201);
});
