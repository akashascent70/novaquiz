// QuizSthal Supabase Edge Function: complete-lesson
// Enforces anti-cheat sequential completion for the 30-Day Computer Challenge
// and records genuine lesson/practice completion in lesson_progress & enrollments.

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

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);

  const authHeader = req.headers.get('authorization') || '';
  if (!authHeader.toLowerCase().startsWith('bearer ')) {
    return jsonResponse({ error: 'Authentication required' }, 401);
  }
  const token = authHeader.slice(7).trim();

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

  const { data: userData, error: authErr } = await adminClient.auth.getUser(token);
  if (authErr || !userData?.user) {
    return jsonResponse({ error: 'Invalid or expired session' }, 401);
  }
  const userId = userData.user.id;

  const { data: prof } = await adminClient
    .from('student_profiles')
    .select('account_status')
    .eq('id', userId)
    .maybeSingle();
  if (prof?.account_status === 'suspended') {
    return jsonResponse({ error: 'Student account is suspended' }, 403);
  }

  const courseId = String(payload.course_id ?? '').trim().toLowerCase();
  const lessonId = String(payload.lesson_id ?? '').trim();
  const dayNumber = payload.day_number !== undefined && payload.day_number !== null ? Number(payload.day_number) : null;
  const practicalConfirmed = Boolean(payload.practical_confirmed);
  const practiceScore = Math.max(0, Math.round(Number(payload.practice_score ?? 0)));
  const practiceTotal = Math.max(0, Math.round(Number(payload.practice_total ?? 0)));

  if (!courseId || !lessonId) {
    return jsonResponse({ error: 'course_id and lesson_id are required' }, 400);
  }
  if (!practicalConfirmed) {
    return jsonResponse({ error: 'Complete the practical task before marking this lesson complete.' }, 400);
  }
  if (practiceTotal > 0 && practiceScore / practiceTotal < 0.6) {
    return jsonResponse({ error: 'Score at least 60% in the practice questions to complete this lesson.' }, 400);
  }

  // Anti-cheat sequential guard for 30 Days Computer Challenge
  if (courseId === '30-days-challenge') {
    if (!Number.isInteger(dayNumber) || dayNumber! < 1 || dayNumber! > 30) {
      return jsonResponse({ error: 'Valid day_number (1..30) is required' }, 400);
    }
    if (dayNumber! > 1) {
      const prevDayId = `day-${String(dayNumber! - 1).padStart(2, '0')}`;
      const { data: prevRow } = await adminClient
        .from('lesson_progress')
        .select('completed')
        .eq('user_id', userId)
        .eq('course_id', '30-days-challenge')
        .eq('lesson_id', prevDayId)
        .maybeSingle();

      if (!prevRow?.completed) {
        return jsonResponse({
          error: `Anti-cheat rule: Complete Day ${dayNumber! - 1} before unlocking Day ${dayNumber}.`,
        }, 403);
      }
    }
  }

  const nowIso = new Date().toISOString();

  await adminClient
    .from('enrollments')
    .upsert({ user_id: userId, course_id: courseId, status: 'in_progress' }, { onConflict: 'user_id,course_id' });

  const { data: progressRow, error: progErr } = await adminClient
    .from('lesson_progress')
    .upsert({
      user_id: userId,
      course_id: courseId,
      lesson_id: lessonId,
      day_number: dayNumber,
      practice_score: practiceScore,
      practice_total: practiceTotal,
      practical_confirmed: true,
      completed: true,
      completed_at: nowIso,
      updated_at: nowIso,
    }, { onConflict: 'user_id,course_id,lesson_id' })
    .select('*')
    .single();

  if (progErr) {
    return jsonResponse({ error: 'Failed to save lesson progress: ' + progErr.message }, 500);
  }

  return jsonResponse({ ok: true, progress: progressRow }, 200);
});
