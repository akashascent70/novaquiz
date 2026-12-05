// QuizSthal Supabase Edge Function: verify-certificate
// Public zero-PII certificate verification endpoint.
// Never exposes student email, mobile number, address, or user_id.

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
  let certNo = String(url.searchParams.get('id') || url.searchParams.get('certificate_number') || '').trim();
  if (!certNo && req.method === 'POST') {
    try {
      const body = await req.json();
      certNo = String(body?.id || body?.certificate_number || '').trim();
    } catch {
      return jsonResponse({ error: 'Invalid JSON' }, 400);
    }
  }

  if (!certNo || !/^[A-Za-z0-9-]{4,40}$/.test(certNo)) {
    return jsonResponse({ error: 'Please provide a valid Certificate ID (e.g. QS-2026-000101).' }, 400);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || Deno.env.get('SB_SECRET_KEY') || '';
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Server environment is not configured' }, 500);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await adminClient.rpc('verify_certificate_public', { cert_no: certNo });
  if (error) {
    return jsonResponse({ error: 'Verification lookup failed' }, 500);
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) {
    return jsonResponse({ found: false, error: 'No matching QuizSthal certificate found for this ID.' }, 404);
  }

  return jsonResponse({ found: true, certificate: row }, 200);
});
