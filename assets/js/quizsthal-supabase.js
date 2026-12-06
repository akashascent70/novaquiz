(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.QuizSthalSupabase = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const ADMIN_SESSION_KEY = 'quizsthal_admin_session_v1';
  const STUDENT_SESSION_KEY = 'quizsthal_student_auth_v1';

  function resolveConfig(settings) {
    const runtime = (typeof globalThis !== 'undefined' && globalThis.QUIZSTHAL_CONFIG) || {};
    const url = String((settings && settings.supabaseUrl) || runtime.supabaseUrl || '').trim().replace(/\/+$/, '');
    const anonKey = String((settings && settings.supabaseAnonKey) || runtime.supabaseAnonKey || '').trim();
    const siteUrl = String((settings && settings.siteUrl) || runtime.siteUrl || (typeof window !== 'undefined' ? window.location.origin : '')).trim().replace(/\/+$/, '');
    return {
      url,
      anonKey,
      siteUrl,
      configured: Boolean(url && anonKey && /^https?:\/\//i.test(url)),
    };
  }

  function loadStorageJson(storageObj, key) {
    try {
      const raw = storageObj ? storageObj.getItem(key) : null;
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function saveStorageJson(storageObj, key, value) {
    try {
      if (!storageObj) return;
      if (!value) storageObj.removeItem(key);
      else storageObj.setItem(key, JSON.stringify(value));
    } catch {}
  }

  function loadAdminSession() {
    const s = typeof sessionStorage !== 'undefined' ? loadStorageJson(sessionStorage, ADMIN_SESSION_KEY) : null;
    if (!s || !s.access_token || !s.user) return null;
    if (s.expires_at && Date.now() >= s.expires_at * 1000 && !s.refresh_token) {
      saveStorageJson(sessionStorage, ADMIN_SESSION_KEY, null);
      return null;
    }
    return s;
  }

  function saveAdminSession(session) {
    if (typeof sessionStorage !== 'undefined') saveStorageJson(sessionStorage, ADMIN_SESSION_KEY, session);
  }

  function loadStudentAuthSession() {
    const s = typeof localStorage !== 'undefined' ? loadStorageJson(localStorage, STUDENT_SESSION_KEY) : null;
    if (!s || !s.access_token || !s.user) return null;
    return s;
  }

  function saveStudentAuthSession(session) {
    if (typeof localStorage !== 'undefined') saveStorageJson(localStorage, STUDENT_SESSION_KEY, session);
  }

  async function refreshAuthSession(rawSession, saveFn, settings) {
    const cfg = resolveConfig(settings);
    if (!cfg.configured || !rawSession) return null;
    const expiresMs = Number(rawSession.expires_at || 0) * 1000;
    if (!expiresMs || Date.now() < expiresMs - 30000) return rawSession;
    if (!rawSession.refresh_token) {
      saveFn(null);
      return null;
    }
    try {
      const res = await fetch(`${cfg.url}/auth/v1/token?grant_type=refresh_token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: cfg.anonKey },
        body: JSON.stringify({ refresh_token: rawSession.refresh_token }),
      });
      if (!res.ok) {
        saveFn(null);
        return null;
      }
      const data = await res.json();
      if (!data || !data.access_token || !data.user) {
        saveFn(null);
        return null;
      }
      const refreshed = {
        access_token: data.access_token,
        refresh_token: data.refresh_token || rawSession.refresh_token,
        expires_at: data.expires_at || Math.floor(Date.now() / 1000) + 3600,
        user: { id: data.user.id, email: data.user.email },
      };
      saveFn(refreshed);
      return refreshed;
    } catch {
      return null;
    }
  }

  function ensureValidAdminSession(settings) {
    const raw = typeof sessionStorage !== 'undefined' ? loadStorageJson(sessionStorage, ADMIN_SESSION_KEY) : null;
    return refreshAuthSession(raw, saveAdminSession, settings);
  }

  function ensureValidStudentSession(settings) {
    const raw = loadStudentAuthSession();
    return refreshAuthSession(raw, saveStudentAuthSession, settings);
  }

  // ==================== STUDENT AUTH & REGISTRATION ====================
  async function studentRegister({ fullName, email, mobileNumber, password }, settings) {
    const cfg = resolveConfig(settings);
    if (!cfg.configured) return { ok: false, reason: 'not_configured', error: 'Cloud backend not configured.' };

    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPhone = String(mobileNumber || '').replace(/\D/g, '');
    const cleanName = String(fullName || '').trim();

    // 1. Prefer Edge Function student-register (atomic duplicate check + profile creation)
    try {
      const fnRes = await fetch(`${cfg.url}/functions/v1/student-register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: cfg.anonKey },
        body: JSON.stringify({
          full_name: cleanName,
          email: cleanEmail,
          mobile_number: cleanPhone,
          password,
        }),
      });
      if (fnRes.status !== 404) {
        const data = await fnRes.json().catch(() => ({}));
        if (!fnRes.ok) {
          return { ok: false, status: fnRes.status, error: data.error || 'Registration failed.' };
        }
        // Immediately sign in to obtain student session JWT
        const signInRes = await studentSignIn({ email: cleanEmail, password }, settings);
        return { ok: true, profile: data.profile, session: signInRes.session || null, mode: 'cloud' };
      }
    } catch {
      // Fallback to /auth/v1/signup if Edge Function is not deployed yet
    }

    // 2. Fallback: Direct Supabase Auth Signup (triggers on_auth_user_created_quizsthal)
    try {
      const signupRes = await fetch(`${cfg.url}/auth/v1/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: cfg.anonKey },
        body: JSON.stringify({
          email: cleanEmail,
          password,
          data: { full_name: cleanName, mobile_number: cleanPhone },
        }),
      });
      const json = await signupRes.json().catch(() => ({}));
      if (!signupRes.ok) {
        return { ok: false, status: signupRes.status, error: json.msg || json.error_description || 'Could not register account.' };
      }
      const userObj = json.user || json;
      let authSession = null;
      if (json.access_token && userObj && userObj.id) {
        authSession = {
          access_token: json.access_token,
          refresh_token: json.refresh_token || '',
          expires_at: json.expires_at || Math.floor(Date.now() / 1000) + 3600,
          user: { id: userObj.id, email: cleanEmail },
        };
        saveStudentAuthSession(authSession);
        await fetch(`${cfg.url}/rest/v1/student_profiles?on_conflict=id`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: cfg.anonKey,
            Authorization: `Bearer ${authSession.access_token}`,
            Prefer: 'resolution=merge-duplicates,return=representation',
          },
          body: JSON.stringify({
            id: userObj.id,
            full_name: cleanName,
            email: cleanEmail,
            mobile_number: cleanPhone,
            role: 'student',
            account_status: 'active',
          }),
        }).catch(() => {});
      }
      return {
        ok: true,
        profile: { id: userObj && userObj.id, full_name: cleanName, email: cleanEmail, mobile_number: cleanPhone, role: 'student', account_status: 'active' },
        session: authSession,
        requiresEmailConfirm: !authSession,
        mode: 'cloud',
      };
    } catch (err) {
      return { ok: false, reason: 'network_error', error: String(err && err.message ? err.message : err) };
    }
  }

  async function studentSignIn({ email, password }, settings) {
    const cfg = resolveConfig(settings);
    if (!cfg.configured) return { ok: false, reason: 'not_configured', error: 'Supabase not configured.' };
    try {
      const res = await fetch(`${cfg.url}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: cfg.anonKey },
        body: JSON.stringify({ email: String(email || '').trim().toLowerCase(), password: String(password || '') }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.access_token || !data.user) {
        return { ok: false, error: data.error_description || data.msg || 'Invalid email or password.' };
      }

      const authSession = {
        access_token: data.access_token,
        refresh_token: data.refresh_token || '',
        expires_at: data.expires_at || Math.floor(Date.now() / 1000) + 3600,
        user: { id: data.user.id, email: data.user.email },
      };

      const profRes = await fetch(
        `${cfg.url}/rest/v1/student_profiles?select=*&id=eq.${encodeURIComponent(data.user.id)}`,
        { headers: { apikey: cfg.anonKey, Authorization: `Bearer ${authSession.access_token}` } }
      );
      const profRows = profRes.ok ? await profRes.json() : [];
      const profile = Array.isArray(profRows) && profRows[0] ? profRows[0] : {
        id: data.user.id,
        full_name: (data.user.user_metadata && data.user.user_metadata.full_name) || data.user.email.split('@')[0],
        email: data.user.email,
        mobile_number: (data.user.user_metadata && data.user.user_metadata.mobile_number) || '',
        role: 'student',
        account_status: 'active',
      };

      if (profile.account_status === 'suspended') {
        return { ok: false, error: 'Your student account is suspended. Please contact QuizSthal support.' };
      }

      // Record last login timestamp cleanly
      fetch(`${cfg.url}/rest/v1/student_profiles?id=eq.${encodeURIComponent(data.user.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', apikey: cfg.anonKey, Authorization: `Bearer ${authSession.access_token}` },
        body: JSON.stringify({ last_login_at: new Date().toISOString() }),
      }).catch(() => {});

      saveStudentAuthSession(authSession);
      return { ok: true, session: authSession, profile };
    } catch (err) {
      return { ok: false, reason: 'network_error', error: String(err && err.message ? err.message : err) };
    }
  }

  async function studentForgotPassword(email, settings) {
    const cfg = resolveConfig(settings);
    if (!cfg.configured) return { ok: false, error: 'Cloud backend not configured.' };
    try {
      const res = await fetch(`${cfg.url}/auth/v1/recover`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: cfg.anonKey },
        body: JSON.stringify({ email: String(email || '').trim().toLowerCase(), redirect_to: `${cfg.siteUrl}/auth/` }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        return { ok: false, error: d.msg || 'Could not send password reset email.' };
      }
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error while requesting password reset.' };
    }
  }

  async function studentSignOut(settings) {
    const cfg = resolveConfig(settings);
    const session = loadStudentAuthSession();
    saveStudentAuthSession(null);
    if (!cfg.configured || !session) return;
    try {
      await fetch(`${cfg.url}/auth/v1/logout`, {
        method: 'POST',
        headers: { apikey: cfg.anonKey, Authorization: `Bearer ${session.access_token}` },
      });
    } catch {}
  }

  async function updateStudentProfile(updates, settings) {
    const cfg = resolveConfig(settings);
    const session = await ensureValidStudentSession(settings);
    if (!cfg.configured || !session) return { ok: false, reason: 'not_authenticated' };
    try {
      const res = await fetch(`${cfg.url}/rest/v1/student_profiles?id=eq.${encodeURIComponent(session.user.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          apikey: cfg.anonKey,
          Authorization: `Bearer ${session.access_token}`,
          Prefer: 'return=representation',
        },
        body: JSON.stringify({
          full_name: updates.fullName,
          mobile_number: updates.mobileNumber,
          updated_at: new Date().toISOString(),
        }),
      });
      if (!res.ok) return { ok: false };
      const rows = await res.json();
      return { ok: true, profile: Array.isArray(rows) ? rows[0] : rows };
    } catch {
      return { ok: false };
    }
  }

  // ==================== QUIZZES & SERVER-SIDE SCORING ====================
  async function fetchQuizPaper(quizId, settings) {
    const cfg = resolveConfig(settings);
    if (!cfg.configured) return { ok: false, reason: 'not_configured' };
    try {
      const fnRes = await fetch(`${cfg.url}/functions/v1/fetch-quiz-paper?quiz_id=${encodeURIComponent(quizId)}`, {
        headers: { apikey: cfg.anonKey },
      });
      if (fnRes.ok) {
        const data = await fnRes.json();
        if (data && Array.isArray(data.questions) && data.questions.length > 0) {
          return { ok: true, quiz: data.quiz || {}, questions: data.questions };
        }
      }
    } catch {}
    return { ok: false, reason: 'unavailable' };
  }

  async function submitAttempt(attemptPayload, settings) {
    const cfg = resolveConfig(settings);
    if (!cfg.configured) return { synced: false, reason: 'not_configured' };
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return { synced: false, reason: 'offline' };

    const studentSession = await ensureValidStudentSession(settings);
    const headers = { 'Content-Type': 'application/json', apikey: cfg.anonKey };
    if (studentSession && studentSession.access_token) {
      headers.Authorization = `Bearer ${studentSession.access_token}`;
    } else if (cfg.anonKey.startsWith('eyJ')) {
      headers.Authorization = `Bearer ${cfg.anonKey}`;
    }

    const answersPayload = Array.isArray(attemptPayload.answers)
      ? attemptPayload.answers.map((a) => ({ id: a.id, selected: a.selected, marked: Boolean(a.marked) }))
      : [];

    try {
      const res = await fetch(`${cfg.url}/functions/v1/submit-quiz-attempt`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          quiz_id: attemptPayload.quizId || attemptPayload.courseId || 'it',
          course_id: attemptPayload.courseId || 'it',
          student_name: attemptPayload.studentName,
          mobile_number: attemptPayload.phone || '0000000000',
          duration_seconds: Number(attemptPayload.durationSeconds || 0),
          answers: answersPayload,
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

  // ==================== LEARNING PROGRESS & CERTIFICATES ====================
  async function syncLessonCompletion(payload, settings) {
    const cfg = resolveConfig(settings);
    const session = await ensureValidStudentSession(settings);
    if (!cfg.configured || !session) return { synced: false, reason: 'not_authenticated' };
    try {
      const res = await fetch(`${cfg.url}/functions/v1/complete-lesson`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: cfg.anonKey,
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { synced: false, status: res.status, error: data.error || 'Could not save lesson progress.' };
      return { synced: true, progress: data.progress };
    } catch {
      return { synced: false, reason: 'network_error' };
    }
  }

  async function issueCertificate(courseId, settings) {
    const cfg = resolveConfig(settings);
    const session = await ensureValidStudentSession(settings);
    if (!cfg.configured || !session) return { ok: false, reason: 'not_authenticated' };
    try {
      const res = await fetch(`${cfg.url}/functions/v1/issue-certificate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: cfg.anonKey,
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ course_id: courseId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, status: res.status, error: data.error || 'Not eligible for certificate yet.' };
      return { ok: true, certificate: data.certificate };
    } catch {
      return { ok: false, reason: 'network_error' };
    }
  }

  async function verifyCertificatePublic(certNo, settings) {
    const cfg = resolveConfig(settings);
    if (!cfg.configured) return { ok: false, reason: 'not_configured' };
    const clean = String(certNo || '').trim();
    try {
      const rpcRes = await fetch(`${cfg.url}/rest/v1/rpc/verify_certificate_public`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: cfg.anonKey },
        body: JSON.stringify({ cert_no: clean }),
      });
      if (rpcRes.ok) {
        const rows = await rpcRes.json();
        const row = Array.isArray(rows) ? rows[0] : rows;
        if (row && row.certificate_number) return { ok: true, found: true, certificate: row };
        return { ok: true, found: false };
      }
      const fnRes = await fetch(`${cfg.url}/functions/v1/verify-certificate?id=${encodeURIComponent(clean)}`, {
        headers: { apikey: cfg.anonKey },
      });
      if (fnRes.ok) {
        const d = await fnRes.json();
        if (d && d.certificate) return { ok: true, found: true, certificate: d.certificate };
      }
      if (fnRes.status === 404) return { ok: true, found: false };
      return { ok: false, reason: 'http_error' };
    } catch {
      return { ok: false, reason: 'network_error' };
    }
  }

  async function fetchStudentCloudData(settings) {
    const cfg = resolveConfig(settings);
    const session = await ensureValidStudentSession(settings);
    if (!cfg.configured || !session) return { ok: false };
    const headers = { apikey: cfg.anonKey, Authorization: `Bearer ${session.access_token}` };
    const uid = encodeURIComponent(session.user.id);
    try {
      const [enrRes, progRes, attRes, certRes] = await Promise.all([
        fetch(`${cfg.url}/rest/v1/enrollments?select=*&user_id=eq.${uid}`, { headers }),
        fetch(`${cfg.url}/rest/v1/lesson_progress?select=*&user_id=eq.${uid}`, { headers }),
        fetch(`${cfg.url}/rest/v1/quiz_attempts?select=*&user_id=eq.${uid}&order=submitted_at.desc&limit=100`, { headers }),
        fetch(`${cfg.url}/rest/v1/certificates?select=*&user_id=eq.${uid}&order=issued_at.desc`, { headers }),
      ]);
      return {
        ok: true,
        enrollments: enrRes.ok ? await enrRes.json() : [],
        lessonProgress: progRes.ok ? await progRes.json() : [],
        attempts: attRes.ok ? await attRes.json() : [],
        certificates: certRes.ok ? await certRes.json() : [],
      };
    } catch {
      return { ok: false };
    }
  }

  // ==================== ADMIN AUTH & CRUD ====================
  async function adminSignIn(email, password, settings) {
    const cfg = resolveConfig(settings);
    if (!cfg.configured) throw new Error('Supabase URL and Publishable/Anon Key are not configured.');

    const authRes = await fetch(`${cfg.url}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: cfg.anonKey },
      body: JSON.stringify({ email: String(email || '').trim(), password: String(password || '') }),
    });
    const authJson = await authRes.json();
    if (!authRes.ok || !authJson.access_token || !authJson.user) {
      throw new Error(authJson.error_description || authJson.msg || 'Invalid Supabase email or password.');
    }

    const checkRes = await fetch(
      `${cfg.url}/rest/v1/admin_users?select=user_id&user_id=eq.${encodeURIComponent(authJson.user.id)}`,
      { headers: { apikey: cfg.anonKey, Authorization: `Bearer ${authJson.access_token}` } }
    );
    if (!checkRes.ok) throw new Error('Could not verify admin_users membership in Supabase.');
    const adminRows = await checkRes.json();
    if (!Array.isArray(adminRows) || adminRows.length === 0) {
      throw new Error('This account is not listed in public.admin_users.');
    }

    const session = {
      access_token: authJson.access_token,
      refresh_token: authJson.refresh_token || '',
      expires_at: authJson.expires_at || Math.floor(Date.now() / 1000) + 3600,
      user: { id: authJson.user.id, email: authJson.user.email },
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
        headers: { apikey: cfg.anonKey, Authorization: `Bearer ${session.access_token}` },
      });
    } catch {}
  }

  async function adminFetch(path, options, settings) {
    const cfg = resolveConfig(settings);
    const session = await ensureValidAdminSession(settings);
    if (!cfg.configured || !session) return { ok: false, reason: !cfg.configured ? 'not_configured' : 'not_authenticated' };
    try {
      const res = await fetch(`${cfg.url}${path}`, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          apikey: cfg.anonKey,
          Authorization: `Bearer ${session.access_token}`,
          ...(options && options.headers ? options.headers : {}),
        },
      });
      if (res.status === 401 || res.status === 403) {
        if (res.status === 401) saveAdminSession(null);
        return { ok: false, reason: 'session_expired', status: res.status };
      }
      if (!res.ok) return { ok: false, reason: 'http_error', status: res.status };
      const data = res.status === 204 ? null : await res.json().catch(() => null);
      return { ok: true, data };
    } catch (err) {
      return { ok: false, reason: 'network_error', message: String(err && err.message ? err.message : err) };
    }
  }

  async function fetchCloudBanksAndSettings(settings) {
    const cfg = resolveConfig(settings);
    if (!cfg.configured) return { ok: false, reason: 'not_configured', banksByCourse: {}, portalSettings: null };
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return { ok: false, reason: 'offline', banksByCourse: {}, portalSettings: null };

    const headers = { apikey: cfg.anonKey };
    if (cfg.anonKey.startsWith('eyJ')) headers.Authorization = `Bearer ${cfg.anonKey}`;
    try {
      const [banksRes, settingsRes] = await Promise.all([
        fetch(`${cfg.url}/rest/v1/course_banks?select=course_id,questions,active_date,updated_at`, { headers }),
        fetch(`${cfg.url}/rest/v1/portal_settings?select=settings,updated_at&id=eq.default`, { headers }),
      ]);
      if (!banksRes.ok) return { ok: false, reason: 'http_error', status: banksRes.status, banksByCourse: {}, portalSettings: null };
      const bankRows = await banksRes.json();
      const banksByCourse = {};
      if (Array.isArray(bankRows)) {
        bankRows.forEach((row) => {
          if (row && row.course_id && Array.isArray(row.questions)) {
            banksByCourse[row.course_id] = { questions: row.questions, activeDate: row.active_date || '', updatedAt: row.updated_at || '' };
          }
        });
      }
      let portalSettings = null;
      if (settingsRes.ok) {
        const settingRows = await settingsRes.json();
        if (Array.isArray(settingRows) && settingRows[0] && settingRows[0].settings) {
          portalSettings = { settings: settingRows[0].settings, updatedAt: settingRows[0].updated_at || '' };
        }
      }
      return { ok: true, banksByCourse, portalSettings };
    } catch (err) {
      return { ok: false, reason: 'network_error', message: String(err && err.message ? err.message : err), banksByCourse: {}, portalSettings: null };
    }
  }

  async function upsertAdminTableRecord(endpointPath, recordPayload, settings) {
    const session = await ensureValidAdminSession(settings);
    if (!session) return { synced: false, reason: 'not_authenticated' };
    const res = await adminFetch(endpointPath, {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
      body: JSON.stringify({ ...recordPayload, updated_at: new Date().toISOString(), updated_by: session.user.id }),
    }, settings);
    if (!res.ok) return { synced: false, reason: res.reason, status: res.status };
    const row = Array.isArray(res.data) ? res.data[0] : res.data;
    return { synced: true, updatedAt: (row && row.updated_at) || new Date().toISOString() };
  }

  function upsertCourseBank(courseId, questions, activeDate, settings) {
    return upsertAdminTableRecord('/rest/v1/course_banks?on_conflict=course_id', {
      course_id: courseId,
      questions: Array.isArray(questions) ? questions : [],
      active_date: String(activeDate || ''),
    }, settings);
  }

  function upsertPortalSettings(portalSettings, settings) {
    const s = portalSettings && typeof portalSettings === 'object' ? portalSettings : {};
    return upsertAdminTableRecord('/rest/v1/portal_settings?on_conflict=id', {
      id: 'default',
      settings: {
        brandName: 'QuizSthal',
        centerName: s.centerName,
        subtitle: s.subtitle,
        siteUrl: s.siteUrl,
        timerMinutes: s.timerMinutes,
        passPercent: s.passPercent,
        questionsPerQuiz: s.questionsPerQuiz,
        shuffleQuestions: Boolean(s.shuffleQuestions),
        autoResetNextDay: Boolean(s.autoResetNextDay),
      },
    }, settings);
  }

  async function fetchAdminStudents(settings) {
    const res = await adminFetch('/rest/v1/student_profiles?select=*&order=created_at.desc&limit=500', { method: 'GET' }, settings);
    return res.ok ? { ok: true, rows: Array.isArray(res.data) ? res.data : [] } : { ok: false, reason: res.reason, rows: [] };
  }

  async function updateAdminStudentStatus(studentId, accountStatus, settings) {
    return adminFetch(`/rest/v1/student_profiles?id=eq.${encodeURIComponent(studentId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ account_status: accountStatus, updated_at: new Date().toISOString() }),
    }, settings);
  }

  async function fetchAdminAttempts(settings) {
    const res = await adminFetch('/rest/v1/quiz_attempts?select=*&order=submitted_at.desc&limit=500', { method: 'GET' }, settings);
    return res.ok ? { ok: true, rows: Array.isArray(res.data) ? res.data : [] } : { ok: false, reason: res.reason, rows: [] };
  }

  async function deleteAdminAttempt(attemptId, settings) {
    return adminFetch(`/rest/v1/quiz_attempts?id=eq.${encodeURIComponent(attemptId)}`, { method: 'DELETE' }, settings);
  }

  async function fetchAdminCertificates(settings) {
    const res = await adminFetch('/rest/v1/certificates?select=*&order=issued_at.desc&limit=500', { method: 'GET' }, settings);
    return res.ok ? { ok: true, rows: Array.isArray(res.data) ? res.data : [] } : { ok: false, reason: res.reason, rows: [] };
  }

  async function revokeAdminCertificate(certId, reason, settings) {
    const session = await ensureValidAdminSession(settings);
    return adminFetch(`/rest/v1/certificates?id=eq.${encodeURIComponent(certId)}`, {
      method: 'PATCH',
      body: JSON.stringify({
        status: 'revoked',
        revoked_reason: String(reason || 'Revoked by administrator').trim(),
        revoked_at: new Date().toISOString(),
        revoked_by: session ? session.user.id : null,
      }),
    }, settings);
  }

  async function fetchPublishedCourses(settings) {
    const cfg = resolveConfig(settings);
    if (!cfg.configured) return { ok: false, rows: [] };
    const headers = { apikey: cfg.anonKey };
    if (cfg.anonKey.startsWith('eyJ')) headers.Authorization = `Bearer ${cfg.anonKey}`;
    try {
      const res = await fetch(
        `${cfg.url}/rest/v1/courses?select=id,slug,title,subtitle,category,total_modules,total_lessons,duration_label,pass_percent,is_published,sort_order,curriculum,updated_at&is_published=eq.true&order=sort_order.asc,id.asc`,
        { headers }
      );
      if (!res.ok) return { ok: false, rows: [] };
      const rows = await res.json();
      return { ok: true, rows: Array.isArray(rows) ? rows : [] };
    } catch {
      return { ok: false, rows: [] };
    }
  }

  async function fetchCourseByIdOrSlug(courseKey, settings) {
    const cfg = resolveConfig(settings);
    const clean = String(courseKey || '').trim().toLowerCase();
    if (!cfg.configured || !clean) return { ok: false, course: null };
    const headers = { apikey: cfg.anonKey };
    if (cfg.anonKey.startsWith('eyJ')) headers.Authorization = `Bearer ${cfg.anonKey}`;
    try {
      const res = await fetch(
        `${cfg.url}/rest/v1/courses?select=*&or=(id.eq.${encodeURIComponent(clean)},slug.eq.${encodeURIComponent(clean)})&limit=1`,
        { headers }
      );
      if (!res.ok) return { ok: false, course: null };
      const rows = await res.json();
      return { ok: true, course: Array.isArray(rows) && rows[0] ? rows[0] : null };
    } catch {
      return { ok: false, course: null };
    }
  }

  async function fetchCourseVideos(courseId, asAdmin, settings) {
    const cfg = resolveConfig(settings);
    const clean = String(courseId || '').trim().toLowerCase();
    if (!cfg.configured || !clean) return { ok: false, rows: [] };
    const path = `/rest/v1/course_videos?select=*&course_id=eq.${encodeURIComponent(clean)}&order=display_order.asc`;
    if (asAdmin) {
      const res = await adminFetch(path, { method: 'GET' }, settings);
      return res.ok ? { ok: true, rows: Array.isArray(res.data) ? res.data : [] } : { ok: false, rows: [] };
    }
    const headers = { apikey: cfg.anonKey };
    if (cfg.anonKey.startsWith('eyJ')) headers.Authorization = `Bearer ${cfg.anonKey}`;
    try {
      const res = await fetch(`${cfg.url}${path}`, { headers });
      if (!res.ok) return { ok: false, rows: [] };
      const rows = await res.json();
      return { ok: true, rows: Array.isArray(rows) ? rows : [] };
    } catch {
      return { ok: false, rows: [] };
    }
  }

  async function fetchAdminCourses(settings) {
    const res = await adminFetch('/rest/v1/courses?select=*&order=sort_order.asc,id.asc', { method: 'GET' }, settings);
    return res.ok ? { ok: true, rows: Array.isArray(res.data) ? res.data : [] } : { ok: false, reason: res.reason, rows: [] };
  }

  async function upsertCourseVideo(videoRecord, settings) {
    return upsertAdminTableRecord('/rest/v1/course_videos?on_conflict=course_id,lesson_id', {
      course_id: videoRecord.courseId,
      module_id: videoRecord.moduleId,
      lesson_id: videoRecord.lessonId,
      youtube_url: videoRecord.youtubeUrl || '',
      youtube_video_id: videoRecord.youtubeVideoId,
      video_title: videoRecord.videoTitle,
      thumbnail_url: videoRecord.thumbnailUrl || '',
      duration_label: videoRecord.durationLabel || '10 Minutes',
      description: videoRecord.description || '',
      display_order: Number(videoRecord.displayOrder || 1),
      is_published: Boolean(videoRecord.isPublished),
    }, settings);
  }

  async function deleteCourseVideo(courseId, lessonId, settings) {
    return adminFetch(
      `/rest/v1/course_videos?course_id=eq.${encodeURIComponent(courseId)}&lesson_id=eq.${encodeURIComponent(lessonId)}`,
      { method: 'DELETE' },
      settings
    );
  }

  function upsertAdminQuiz(quiz, settings) {
    return upsertAdminTableRecord('/rest/v1/quizzes?on_conflict=id', {
      id: quiz.id,
      title: quiz.title,
      title_hi: quiz.titleHi || '',
      category: quiz.category || 'Practice Quiz',
      description: quiz.description || '',
      duration_minutes: Number(quiz.durationMinutes || 30),
      pass_percent: Number(quiz.passPercent || 40),
      question_limit: Number(quiz.questionLimit || 0),
      is_published: quiz.isPublished !== false,
      is_practice: Boolean(quiz.isPractice),
      linked_course_id: quiz.linkedCourseId || null,
      questions: Array.isArray(quiz.questions) ? quiz.questions : [],
    }, settings);
  }

  function upsertAdminCourse(course, settings) {
    return upsertAdminTableRecord('/rest/v1/courses?on_conflict=id', {
      id: course.id,
      slug: course.slug || course.id,
      title: course.title,
      subtitle: course.subtitle || '',
      category: course.category || 'Learning Path',
      total_modules: Number(course.totalModules || 1),
      total_lessons: Number(course.totalLessons || 1),
      duration_label: course.durationLabel || 'Self-paced',
      pass_percent: Number(course.passPercent || 60),
      is_published: course.isPublished !== false,
      sort_order: Number(course.sortOrder ?? 10),
      curriculum: course.curriculum || {},
    }, settings);
  }

  return {
    resolveConfig,
    loadAdminSession,
    ensureValidAdminSession,
    saveAdminSession,
    loadStudentAuthSession,
    ensureValidStudentSession,
    saveStudentAuthSession,
    studentRegister,
    studentSignIn,
    studentForgotPassword,
    studentSignOut,
    updateStudentProfile,
    fetchQuizPaper,
    submitAttempt,
    syncLessonCompletion,
    issueCertificate,
    verifyCertificatePublic,
    fetchStudentCloudData,
    adminSignIn,
    adminSignOut,
    fetchCloudBanksAndSettings,
    fetchPublishedCourses,
    fetchCourseByIdOrSlug,
    fetchCourseVideos,
    fetchAdminCourses,
    upsertCourseVideo,
    deleteCourseVideo,
    upsertCourseBank,
    upsertPortalSettings,
    fetchAdminStudents,
    updateAdminStudentStatus,
    fetchAdminAttempts,
    deleteAdminAttempt,
    fetchAdminCertificates,
    revokeAdminCertificate,
    upsertAdminQuiz,
    upsertAdminCourse,
  };
}));
