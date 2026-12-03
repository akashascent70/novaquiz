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

  function loadRawAdminSession() {
    try {
      const raw = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(AUTH_SESSION_KEY) : null;
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.access_token || !parsed.user) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  function loadAdminSession() {
    const parsed = loadRawAdminSession();
    if (!parsed) return null;
    if (parsed.expires_at && Date.now() >= parsed.expires_at * 1000) {
      if (!parsed.refresh_token) saveAdminSession(null);
      return null;
    }
    return parsed;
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
      refresh_token: authJson.refresh_token || '',
      expires_at: authJson.expires_at || Math.floor(Date.now() / 1000) + 3600,
      user: {
        id: authJson.user.id,
        email: authJson.user.email,
      },
    };
    saveAdminSession(session);
    return session;
  }

  async function ensureValidAdminSession(settings) {
    const cfg = resolveConfig(settings);
    const session = loadRawAdminSession();
    if (!cfg.configured || !session) return null;
    const expiresMs = Number(session.expires_at || 0) * 1000;
    if (!expiresMs || Date.now() < expiresMs - 30000) {
      return session;
    }
    if (!session.refresh_token) {
      saveAdminSession(null);
      return null;
    }
    try {
      const res = await fetch(`${cfg.url}/auth/v1/token?grant_type=refresh_token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: cfg.anonKey,
        },
        body: JSON.stringify({ refresh_token: session.refresh_token }),
      });
      if (!res.ok) {
        saveAdminSession(null);
        return null;
      }
      const data = await res.json();
      if (!data || !data.access_token || !data.user) {
        saveAdminSession(null);
        return null;
      }
      const refreshed = {
        access_token: data.access_token,
        refresh_token: data.refresh_token || session.refresh_token,
        expires_at: data.expires_at || Math.floor(Date.now() / 1000) + 3600,
        user: {
          id: data.user.id,
          email: data.user.email,
        },
      };
      saveAdminSession(refreshed);
      return refreshed;
    } catch {
      return null;
    }
  }

  async function fetchCloudBanksAndSettings(settings) {
    const cfg = resolveConfig(settings);
    if (!cfg.configured) {
      return { ok: false, reason: 'not_configured', banksByCourse: {}, portalSettings: null };
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { ok: false, reason: 'offline', banksByCourse: {}, portalSettings: null };
    }

    const headers = { apikey: cfg.anonKey };
    if (cfg.anonKey.startsWith('eyJ')) {
      headers.Authorization = `Bearer ${cfg.anonKey}`;
    }

    try {
      const [banksRes, settingsRes] = await Promise.all([
        fetch(`${cfg.url}/rest/v1/course_banks?select=course_id,questions,active_date,updated_at`, { headers }),
        fetch(`${cfg.url}/rest/v1/portal_settings?select=settings,updated_at&id=eq.default`, { headers }),
      ]);

      if (!banksRes.ok) {
        return { ok: false, reason: 'http_error', status: banksRes.status, banksByCourse: {}, portalSettings: null };
      }

      const bankRows = await banksRes.json();
      const banksByCourse = {};
      if (Array.isArray(bankRows)) {
        bankRows.forEach((row) => {
          if (row && ['it', 'soft', 'tailoring'].includes(row.course_id) && Array.isArray(row.questions)) {
            banksByCourse[row.course_id] = {
              questions: row.questions,
              activeDate: row.active_date || '',
              updatedAt: row.updated_at || '',
            };
          }
        });
      }

      let portalSettings = null;
      if (settingsRes.ok) {
        const settingRows = await settingsRes.json();
        if (Array.isArray(settingRows) && settingRows[0] && settingRows[0].settings) {
          portalSettings = {
            settings: settingRows[0].settings,
            updatedAt: settingRows[0].updated_at || '',
          };
        }
      }

      return { ok: true, banksByCourse, portalSettings };
    } catch (err) {
      return {
        ok: false,
        reason: 'network_error',
        message: String(err && err.message ? err.message : err),
        banksByCourse: {},
        portalSettings: null,
      };
    }
  }

  async function upsertAdminTableRecord(endpointPath, recordPayload, settings) {
    const cfg = resolveConfig(settings);
    if (!cfg.configured) {
      return { synced: false, reason: 'not_configured' };
    }
    const session = await ensureValidAdminSession(settings);
    if (!session) {
      return { synced: false, reason: 'not_authenticated' };
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { synced: false, reason: 'offline' };
    }

    try {
      const res = await fetch(`${cfg.url}${endpointPath}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: cfg.anonKey,
          Authorization: `Bearer ${session.access_token}`,
          Prefer: 'resolution=merge-duplicates,return=representation',
        },
        body: JSON.stringify({
          ...recordPayload,
          updated_at: new Date().toISOString(),
          updated_by: session.user.id,
        }),
      });

      if (res.status === 401 || res.status === 403) {
        if (res.status === 401) saveAdminSession(null);
        return { synced: false, reason: 'session_expired', status: res.status };
      }
      if (!res.ok) {
        const text = await res.text();
        return { synced: false, reason: 'http_error', status: res.status, message: text.slice(0, 200) };
      }
      const rows = await res.json();
      const row = Array.isArray(rows) ? rows[0] : rows;
      return { synced: true, updatedAt: (row && row.updated_at) || new Date().toISOString() };
    } catch (err) {
      return { synced: false, reason: 'network_error', message: String(err && err.message ? err.message : err) };
    }
  }

  function upsertCourseBank(courseId, questions, activeDate, settings) {
    return upsertAdminTableRecord(
      '/rest/v1/course_banks?on_conflict=course_id',
      {
        course_id: courseId,
        questions: Array.isArray(questions) ? questions : [],
        active_date: String(activeDate || ''),
      },
      settings
    );
  }

  function upsertPortalSettings(portalSettings, settings) {
    const s = portalSettings && typeof portalSettings === 'object' ? portalSettings : {};
    return upsertAdminTableRecord(
      '/rest/v1/portal_settings?on_conflict=id',
      {
        id: 'default',
        settings: {
          centerName: s.centerName,
          subtitle: s.subtitle,
          timerMinutes: s.timerMinutes,
          passPercent: s.passPercent,
          questionsPerQuiz: s.questionsPerQuiz,
          shuffleQuestions: Boolean(s.shuffleQuestions),
          autoResetNextDay: Boolean(s.autoResetNextDay),
        },
      },
      settings
    );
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
    const session = await ensureValidAdminSession(settings);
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
    const session = await ensureValidAdminSession(settings);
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
    ensureValidAdminSession,
    saveAdminSession,
    submitAttempt,
    adminSignIn,
    adminSignOut,
    fetchAdminAttempts,
    deleteAdminAttempt,
    fetchCloudBanksAndSettings,
    upsertCourseBank,
    upsertPortalSettings,
  };
}));
