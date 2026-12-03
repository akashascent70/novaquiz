(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.NovaQuizSupabase = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const AUTH_SESSION_KEY = 'novaquiz_supabase_admin_session_v1';

  function resolveConfig(settings) {
    const runtime = (typeof globalThis !== 'undefined' && globalThis.NOVAQUIZ_CONFIG) || {};
    const url = String((settings && settings.supabaseUrl) || runtime.supabaseUrl || '').trim().replace(/\/+$/, '');
    const anonKey = String((settings && settings.supabaseAnonKey) || runtime.supabaseAnonKey || '').trim();
    return {
      url,
      anonKey,
      configured: Boolean(url && anonKey && /^https?:\/\//i.test(url)),
    };
  }

  function loadAdminSession() {
    try {
      const raw = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(AUTH_SESSION_KEY) : null;
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.access_token || !parsed.user) return null;
      if (parsed.expires_at && Date.now() >= parsed.expires_at * 1000) {
        sessionStorage.removeItem(AUTH_SESSION_KEY);
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  function saveAdminSession(session) {
    try {
      if (typeof sessionStorage === 'undefined') return;
      if (!session) {
        sessionStorage.removeItem(AUTH_SESSION_KEY);
      } else {
        sessionStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(session));
      }
    } catch {
      // Ignore storage access errors
    }
  }

  async function submitAttempt(attempt, settings, turnstileToken) {
    const cfg = resolveConfig(settings);
    if (!cfg.configured) {
      return { synced: false, reason: 'not_configured' };
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { synced: false, reason: 'offline' };
    }

    const endpoint = `${cfg.url}/functions/v1/submit-quiz-attempt`;
    const headers = {
      'Content-Type': 'application/json',
      apikey: cfg.anonKey,
    };
    if (cfg.anonKey.startsWith('eyJ')) {
      headers.Authorization = `Bearer ${cfg.anonKey}`;
    }
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          student_name: attempt.studentName,
          mobile_number: attempt.phone,
          course_id: attempt.courseId || 'it',
          score: attempt.score,
          total: attempt.total,
          percentage: attempt.percentage,
          passed: Boolean(attempt.passed),
          duration_seconds: Number(attempt.durationSeconds || 0),
          answer_review: Array.isArray(attempt.answers) ? attempt.answers : [],
          turnstile_token: turnstileToken || undefined,
        }),
      });

      if (!res.ok) {
        const text = await res.text();
        return { synced: false, reason: 'http_error', status: res.status, message: text.slice(0, 200) };
      }

      const data = await res.json();
      return { synced: true, remoteRecord: data && data.attempt ? data.attempt : null };
    } catch (err) {
      return { synced: false, reason: 'network_error', message: String(err && err.message ? err.message : err) };
    }
  }

  async function adminSignIn(email, password, settings) {
    const cfg = resolveConfig(settings);
    if (!cfg.configured) {
      throw new Error('Supabase URL and Publishable/Anon Key are not configured.');
    }

    const authRes = await fetch(`${cfg.url}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: cfg.anonKey,
      },
      body: JSON.stringify({ email: String(email || '').trim(), password: String(password || '') }),
    });

    const authJson = await authRes.json();
    if (!authRes.ok || !authJson.access_token || !authJson.user) {
      throw new Error(authJson.error_description || authJson.msg || 'Invalid Supabase email or password.');
    }

    // Verify allow-list membership in public.admin_users via RLS
    const checkRes = await fetch(
      `${cfg.url}/rest/v1/admin_users?select=user_id&user_id=eq.${encodeURIComponent(authJson.user.id)}`,
      {
        headers: {
          apikey: cfg.anonKey,
          Authorization: `Bearer ${authJson.access_token}`,
        },
      }
    );

    if (!checkRes.ok) {
      throw new Error('Could not verify admin_users membership in Supabase.');
    }
    const adminRows = await checkRes.json();
    if (!Array.isArray(adminRows) || adminRows.length === 0) {
      throw new Error('This account is not listed in public.admin_users.');
    }

    const session = {
      access_token: authJson.access_token,
      expires_at: authJson.expires_at || Math.floor(Date.now() / 1000) + 3600,
      user: {
        id: authJson.user.id,
        email: authJson.user.email,
      },
    };
    saveAdminSession(session);
    return session;
  }

  async function adminSignOut(settings) {
    const cfg = resolveConfig(settings);
    const session = loadAdminSession();
    saveAdminSession(null);
    if (!cfg.configured || !session) return;
    try {
      await fetch(`${cfg.url}/auth/v1/logout`, {
        method: 'POST',
        headers: {
          apikey: cfg.anonKey,
          Authorization: `Bearer ${session.access_token}`,
        },
      });
    } catch {
      // Best-effort signout
    }
  }

  async function fetchAdminAttempts(settings) {
    const cfg = resolveConfig(settings);
    const session = loadAdminSession();
    if (!cfg.configured || !session) {
      return { ok: false, reason: !cfg.configured ? 'not_configured' : 'not_authenticated', rows: [] };
    }

    try {
      const res = await fetch(
        `${cfg.url}/rest/v1/quiz_attempts?select=*&order=submitted_at.desc&limit=500`,
        {
          headers: {
            apikey: cfg.anonKey,
            Authorization: `Bearer ${session.access_token}`,
          },
        }
      );

      if (res.status === 401 || res.status === 403) {
        saveAdminSession(null);
        return { ok: false, reason: 'session_expired', rows: [] };
      }
      if (!res.ok) {
        return { ok: false, reason: 'http_error', status: res.status, rows: [] };
      }
      const rows = await res.json();
      return { ok: true, rows: Array.isArray(rows) ? rows : [] };
    } catch (err) {
      return { ok: false, reason: 'network_error', message: String(err && err.message ? err.message : err), rows: [] };
    }
  }

  async function deleteAdminAttempt(attemptId, settings) {
    const cfg = resolveConfig(settings);
    const session = loadAdminSession();
    if (!cfg.configured || !session) return { ok: false };
    try {
      const res = await fetch(
        `${cfg.url}/rest/v1/quiz_attempts?id=eq.${encodeURIComponent(attemptId)}`,
        {
          method: 'DELETE',
          headers: {
            apikey: cfg.anonKey,
            Authorization: `Bearer ${session.access_token}`,
          },
        }
      );
      return { ok: res.ok };
    } catch {
      return { ok: false };
    }
  }

  return {
    resolveConfig,
    loadAdminSession,
    saveAdminSession,
    submitAttempt,
    adminSignIn,
    adminSignOut,
    fetchAdminAttempts,
    deleteAdminAttempt,
  };
}));
