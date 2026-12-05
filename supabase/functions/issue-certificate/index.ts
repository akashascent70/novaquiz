// QuizSthal Supabase Edge Function: issue-certificate
// Enforces strict backend completion & passing score rules before issuing
// an official QuizSthal certificate record with sequential QS-YYYY-NNNNNN ID.

import { createClient } from 'jsr:@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function computeGrade(pct: number): string {
  if (pct >= 90) return 'A+ (Distinction)';
  if (pct >= 75) return 'A (First Class)';
  if (pct >= 60) return 'B (Merit)';
  return 'C (Pass)';
}

const COURSE_CERT_CONFIG: Record<string, {
  title: string;
  templateType: 'challenge_30' | 'computer_basics' | 'ms_office' | 'course_assessment';
  durationLabel: string;
  requiredLessonCount: number;
  quizIds: string[];
}> = {
  '30-days-challenge': {
    title: '30 Days Computer Challenge',
    templateType: 'challenge_30',
    durationLabel: '30 Days Structured Track',
    requiredLessonCount: 30,
    quizIds: ['challenge-30-final'],
  },
  'computer-basics': {
    title: 'Computer Basics: Zero to Hero',
    templateType: 'computer_basics',
    durationLabel: '7-Module Foundation Course',
    requiredLessonCount: 18,
    quizIds: ['cb-final'],
  },
  'ms-office': {
    title: 'Complete MS Office Course (Word, Excel & PowerPoint)',
    templateType: 'ms_office',
    durationLabel: 'Comprehensive Office Track',
    requiredLessonCount: 24,
    quizIds: ['ms-office-final'],
  },
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);

  const authHeader = req.headers.get('authorization') || '';
  if (!authHeader.toLowerCase().startsWith('bearer ')) {
    return jsonResponse({ error: 'Student login required to issue certificates' }, 401);
  }
  const token = authHeader.slice(7).trim();

  let payload: Record<string, unknown>;
  try {
    payload = await req.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON payload' }, 400);
  }

  const courseId = String(payload.course_id ?? '').trim().toLowerCase();
  if (!courseId) return jsonResponse({ error: 'course_id is required' }, 400);

  const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || Deno.env.get('SB_SECRET_KEY') || '';
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Server environment is not configured' }, 500);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: authErr } = await adminClient.auth.getUser(token);
  if (authErr || !userData?.user) {
    return jsonResponse({ error: 'Invalid or expired student session' }, 401);
  }
  const userId = userData.user.id;

  const { data: profile } = await adminClient
    .from('student_profiles')
    .select('full_name, account_status')
    .eq('id', userId)
    .maybeSingle();

  if (!profile || profile.account_status === 'suspended') {
    return jsonResponse({ error: 'Active student profile not found' }, 403);
  }

  const cfg = COURSE_CERT_CONFIG[courseId];
  const quizIds = cfg ? cfg.quizIds : [courseId];

  // 1. Check required lessons if this is a structured course or 30-day challenge
  if (cfg && cfg.requiredLessonCount > 0) {
    const { count: completedLessons } = await adminClient
      .from('lesson_progress')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('course_id', courseId)
      .eq('completed', true);

    if ((completedLessons || 0) < cfg.requiredLessonCount) {
      return jsonResponse({
        error: `Complete all ${cfg.requiredLessonCount} required lessons/days before claiming your certificate (${completedLessons || 0} completed).`,
      }, 403);
    }
  }

  // 2. Check passing final assessment in quiz_attempts
  const { data: passingAttempt } = await adminClient
    .from('quiz_attempts')
    .select('score, total, percentage, passed, submitted_at')
    .eq('user_id', userId)
    .in('course_id', quizIds)
    .eq('passed', true)
    .order('percentage', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!passingAttempt) {
    return jsonResponse({
      error: 'Pass the final assessment to unlock this QuizSthal Certificate.',
    }, 403);
  }

  // 3. Return existing valid certificate for same user + course if already issued
  const { data: existingCert } = await adminClient
    .from('certificates')
    .select('*')
    .eq('user_id', userId)
    .eq('course_id', courseId)
    .eq('status', 'valid')
    .order('issued_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existingCert) {
    return jsonResponse({ ok: true, certificate: existingCert, existing: true }, 200);
  }

  const { data: certNoData, error: seqErr } = await adminClient.rpc('next_certificate_number');
  if (seqErr || !certNoData) {
    return jsonResponse({ error: 'Could not generate certificate serial number' }, 500);
  }

  const pct = Number(passingAttempt.percentage || 0);
  const courseTitle = cfg ? cfg.title : `Quiz Assessment (${courseId.toUpperCase()})`;
  const templateType = cfg ? cfg.templateType : 'course_assessment';
  const durationLabel = cfg ? cfg.durationLabel : 'Skill Assessment';

  const { data: createdCert, error: insertErr } = await adminClient
    .from('certificates')
    .insert({
      certificate_number: String(certNoData),
      user_id: userId,
      student_name: profile.full_name,
      course_id: courseId,
      course_title: courseTitle,
      template_type: templateType,
      duration_label: durationLabel,
      score: passingAttempt.score,
      total: passingAttempt.total,
      percentage: pct,
      grade: computeGrade(pct),
      status: 'valid',
    })
    .select('*')
    .single();

  if (insertErr) {
    return jsonResponse({ error: 'Failed to issue certificate: ' + insertErr.message }, 500);
  }

  if (cfg) {
    await adminClient
      .from('enrollments')
      .upsert({
        user_id: userId,
        course_id: courseId,
        status: 'completed',
        completed_at: new Date().toISOString(),
      }, { onConflict: 'user_id,course_id' });
  }

  return jsonResponse({ ok: true, certificate: createdCert }, 201);
});
