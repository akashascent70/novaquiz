// QuizSthal Supabase Edge Function: student-register
// Validates student details, prevents duplicate emails/mobiles, creates Auth user
// and persists student_profiles immediately so students appear in Admin Panel.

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

  let payload: Record<string, unknown>;
  try {
    payload = await req.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON payload' }, 400);
  }

  const fullName = String(payload.full_name ?? '').trim();
  const email = String(payload.email ?? '').trim().toLowerCase();
  const mobileNumber = String(payload.mobile_number ?? '').replace(/\D/g, '');
  const password = String(payload.password ?? '');

  if (fullName.length < 2 || fullName.length > 120) {
    return jsonResponse({ error: 'Full name must be between 2 and 120 characters.' }, 400);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return jsonResponse({ error: 'Please enter a valid email address.' }, 400);
  }
  if (!/^[0-9]{10}$/.test(mobileNumber)) {
    return jsonResponse({ error: 'Mobile number must be exactly 10 digits.' }, 400);
  }
  if (password.length < 6 || password.length > 128) {
    return jsonResponse({ error: 'Password must be at least 6 characters.' }, 400);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || Deno.env.get('SB_SECRET_KEY') || '';
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Server environment is not configured' }, 500);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Duplicate check on student_profiles before creating Auth user
  const { data: existingByEmail } = await adminClient
    .from('student_profiles')
    .select('id')
    .ilike('email', email)
    .maybeSingle();
  if (existingByEmail) {
    return jsonResponse({ error: 'An account with this email is already registered. Please log in.' }, 409);
  }

  const { data: existingByMobile } = await adminClient
    .from('student_profiles')
    .select('id')
    .eq('mobile_number', mobileNumber)
    .maybeSingle();
  if (existingByMobile) {
    return jsonResponse({ error: 'This 10-digit mobile number is already registered.' }, 409);
  }

  const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      full_name: fullName,
      mobile_number: mobileNumber,
    },
  });

  if (createErr || !created?.user) {
    const msg = createErr?.message || 'Registration failed.';
    const status = /already|exists|registered/i.test(msg) ? 409 : 400;
    return jsonResponse({ error: msg }, status);
  }

  const { data: profile, error: profErr } = await adminClient
    .from('student_profiles')
    .upsert({
      id: created.user.id,
      full_name: fullName,
      email,
      mobile_number: mobileNumber,
      role: 'student',
      account_status: 'active',
      updated_at: new Date().toISOString(),
    })
    .select('id, full_name, email, mobile_number, role, account_status, created_at')
    .single();

  if (profErr) {
    return jsonResponse({ error: 'Profile sync failed: ' + profErr.message }, 500);
  }

  return jsonResponse({ ok: true, profile }, 201);
});
