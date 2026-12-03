// NovaQuiz Supabase Edge Function: submit-quiz-attempt
// Validates student quiz submissions, optionally verifies Cloudflare Turnstile,
// applies basic per-IP throttling, and inserts into public.quiz_attempts using
// server-side SUPABASE_SERVICE_ROLE_KEY (never exposed to browser clients).

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const VALID_COURSES = new Set(['it', 'soft', 'tailoring']);
const RATE_WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 25;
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

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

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

  const studentName = String(payload.student_name ?? '').trim();
  const mobileNumber = String(payload.mobile_number ?? '').trim();
  const courseId = String(payload.course_id ?? '').trim();
  const score = Number(payload.score);
  const total = Number(payload.total);
  const percentage = Number(payload.percentage);
  const passed = Boolean(payload.passed);
  const durationSeconds = Math.max(0, Math.round(Number(payload.duration_seconds ?? 0)));
  const answerReview = Array.isArray(payload.answer_review) ? payload.answer_review.slice(0, 250) : [];

  if (studentName.length < 1 || studentName.length > 120) {
    return jsonResponse({ error: 'student_name must be between 1 and 120 characters' }, 400);
  }
  if (!/^[0-9]{10}$/.test(mobileNumber)) {
    return jsonResponse({ error: 'mobile_number must be a 10-digit number' }, 400);
  }
  if (!VALID_COURSES.has(courseId)) {
    return jsonResponse({ error: 'Invalid course_id' }, 400);
  }
  if (!Number.isInteger(total) || total <= 0 || !Number.isInteger(score) || score < 0 || score > total) {
    return jsonResponse({ error: 'Invalid score or total' }, 400);
  }
  if (!Number.isFinite(percentage) || percentage < 0 || percentage > 100) {
    return jsonResponse({ error: 'Invalid percentage' }, 400);
  }

  const turnstileSecret = Deno.env.get('TURNSTILE_SECRET_KEY');
  if (turnstileSecret) {
    const token = String(payload.turnstile_token ?? '').trim();
    if (!token) {
      return jsonResponse({ error: 'Verification token required' }, 400);
    }
    const form = new URLSearchParams({ secret: turnstileSecret, response: token, remoteip: clientIp });
    const verifyRes = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: form,
    });
    const verifyJson = await verifyRes.json();
    if (!verifyJson?.success) {
      return jsonResponse({ error: 'Verification failed' }, 403);
    }
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Server environment is not configured' }, 500);
  }

  const insertRes = await fetch(`${supabaseUrl}/rest/v1/quiz_attempts`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
      Prefer: 'return=representation',
    },
    body: JSON.stringify({
      student_name: studentName,
      mobile_number: mobileNumber,
      course_id: courseId,
      score,
      total,
      percentage: Number(percentage.toFixed(2)),
      passed,
      duration_seconds: durationSeconds,
      answer_review: answerReview,
    }),
  });

  if (!insertRes.ok) {
    const errText = await insertRes.text();
    return jsonResponse({ error: 'Failed to persist quiz attempt', details: errText.slice(0, 200) }, 502);
  }

  const rows = await insertRes.json();
  return jsonResponse({ ok: true, attempt: Array.isArray(rows) ? rows[0] : rows }, 201);
});
