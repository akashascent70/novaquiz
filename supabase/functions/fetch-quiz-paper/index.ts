// QuizSthal Supabase Edge Function: fetch-quiz-paper
// Serves active quiz questions WITHOUT correctIndex so answers cannot be inspected client-side.

import { createClient } from 'jsr:@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });

  const url = new URL(req.url);
  let quizId = String(url.searchParams.get('quiz_id') || '').trim().toLowerCase();
  if (!quizId && req.method === 'POST') {
    try {
      const body = await req.json();
      quizId = String(body?.quiz_id || '').trim().toLowerCase();
    } catch {
      return jsonResponse({ error: 'Invalid JSON' }, 400);
    }
  }

  if (!quizId || !/^[a-z0-9_-]{1,64}$/.test(quizId)) {
    return jsonResponse({ error: 'quiz_id is required' }, 400);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || Deno.env.get('SB_SECRET_KEY') || '';
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Server environment is not configured' }, 500);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: quizRow } = await adminClient
    .from('quizzes')
    .select('id, title, title_hi, category, description, duration_minutes, pass_percent, question_limit, is_published, questions')
    .eq('id', quizId)
    .maybeSingle();

  let rawQuestions: Array<Record<string, unknown>> = [];
  let meta: Record<string, unknown> = { id: quizId };

  if (quizRow && Array.isArray(quizRow.questions) && quizRow.questions.length > 0) {
    if (!quizRow.is_published) return jsonResponse({ error: 'Quiz unavailable' }, 404);
    rawQuestions = quizRow.questions;
    meta = {
      id: quizRow.id,
      title: quizRow.title,
      title_hi: quizRow.title_hi,
      category: quizRow.category,
      description: quizRow.description,
      duration_minutes: quizRow.duration_minutes,
      pass_percent: quizRow.pass_percent,
      question_limit: quizRow.question_limit,
    };
  } else {
    const { data: bankRow } = await adminClient
      .from('course_banks')
      .select('course_id, questions, active_date')
      .eq('course_id', quizId)
      .maybeSingle();
    if (bankRow && Array.isArray(bankRow.questions)) {
      rawQuestions = bankRow.questions;
      meta = { id: bankRow.course_id, active_date: bankRow.active_date };
    }
  }

  const sanitizedQuestions = rawQuestions.map((q, idx) => ({
    id: String(q.id || `q_${idx + 1}`),
    topic: String(q.topic || 'General'),
    prompt: String(q.prompt || q.question || ''),
    choices: Array.isArray(q.choices) ? q.choices : (Array.isArray(q.options) ? q.options : []),
  }));

  return jsonResponse({ ok: true, quiz: meta, questions: sanitizedQuestions }, 200);
});
