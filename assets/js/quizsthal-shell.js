(function () {
  'use strict';

  const Core = window.QuizSthalCore;
  const Supa = window.QuizSthalSupabase;
  if (!Core) throw new Error('QuizSthalCore must be loaded before quizsthal-shell.js');

  let stateCache = null;
  let confirmCallback = null;
  const loadedScripts = new Map();

  function getRootPrefix() {
    const attr = document.documentElement.getAttribute('data-root-prefix');
    return attr || './';
  }

  function resolveAssetUrl(relPath) {
    const clean = String(relPath || '').replace(/^\/+/, '');
    return `${getRootPrefix()}${clean}`;
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDateIN(iso) {
    const d = iso ? new Date(iso) : new Date();
    if (Number.isNaN(d.getTime())) return String(iso || '—');
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function getState() {
    if (!stateCache) {
      const defaultIt = Array.isArray(window.QUIZSTHAL_IT_QUESTIONS) ? window.QUIZSTHAL_IT_QUESTIONS : [];
      stateCache = Core.loadOrMigrateState(window.localStorage, defaultIt, Core.getLocalDateStr()).state;
    }
    return stateCache;
  }

  function saveState(nextState) {
    if (nextState) stateCache = nextState;
    if (!stateCache) return;
    try {
      window.localStorage.setItem(Core.STORAGE_KEY, JSON.stringify(stateCache));
    } catch {}
  }

  function showToast(message, type) {
    let container = document.getElementById('qs-toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'qs-toast-container';
      container.className = 'fixed top-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0';
      document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    const styles = {
      success: 'bg-emerald-600 text-white',
      error: 'bg-rose-600 text-white',
      warning: 'bg-amber-600 text-white',
      info: 'bg-slate-900 text-white',
    };
    toast.setAttribute('role', 'status');
    toast.className = `pointer-events-auto px-4 py-3 rounded-xl shadow-lg text-sm font-medium flex items-center justify-between gap-3 ${styles[type] || styles.info}`;
    toast.innerHTML = `<span>${escapeHtml(message)}</span>`;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.2s ease';
      setTimeout(() => toast.remove(), 220);
    }, 3400);
  }

  function ensureConfirmModal() {
    let modal = document.getElementById('qs-confirm-modal');
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = 'qs-confirm-modal';
    modal.className = 'hidden fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4';
    modal.innerHTML = `
      <div class="bg-white rounded-2xl max-w-sm w-full p-6 shadow-xl">
        <h3 id="qs-confirm-title" class="text-lg font-bold text-slate-900 mb-2">Confirm Action</h3>
        <p id="qs-confirm-message" class="text-sm text-slate-600 mb-5">Are you sure?</p>
        <div class="flex items-center justify-end gap-2">
          <button id="qs-confirm-cancel" type="button" class="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-sm font-semibold">Cancel</button>
          <button id="qs-confirm-ok" type="button" class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold">Confirm</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    document.getElementById('qs-confirm-cancel').addEventListener('click', closeConfirmModal);
    document.getElementById('qs-confirm-ok').addEventListener('click', () => {
      const cb = confirmCallback;
      closeConfirmModal();
      if (typeof cb === 'function') cb();
    });
    return modal;
  }

  function openConfirmModal(title, message, okLabel, isDanger, onConfirm) {
    const modal = ensureConfirmModal();
    document.getElementById('qs-confirm-title').textContent = title;
    document.getElementById('qs-confirm-message').textContent = message;
    const okBtn = document.getElementById('qs-confirm-ok');
    okBtn.textContent = okLabel || 'Confirm';
    okBtn.className = isDanger
      ? 'px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold'
      : 'px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold';
    confirmCallback = onConfirm;
    modal.classList.remove('hidden');
  }

  function closeConfirmModal() {
    const modal = document.getElementById('qs-confirm-modal');
    if (modal) modal.classList.add('hidden');
    confirmCallback = null;
  }

  function loadScriptOnce(relPath) {
    if (loadedScripts.has(relPath)) return loadedScripts.get(relPath);
    const p = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = resolveAssetUrl(relPath);
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error(`Failed to load ${relPath}`));
      document.head.appendChild(script);
    });
    loadedScripts.set(relPath, p);
    return p;
  }

  async function fetchJson(relPath) {
    const res = await fetch(resolveAssetUrl(relPath));
    if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${relPath}`);
    return res.json();
  }

  function getSiteUrl() {
    const cfg = (window.QUIZSTHAL_CONFIG) || {};
    const st = getState();
    const raw = (st.settings && st.settings.siteUrl) || cfg.siteUrl || window.location.origin;
    return String(raw || window.location.origin).replace(/\/+$/, '');
  }

  function updateHeaderSessionUI() {
    const st = getState();
    const session = st.studentSession;
    const guestGroup = document.getElementById('qs-header-guest-actions');
    const studentGroup = document.getElementById('qs-header-student-pill');
    const mobileStudentGroup = document.getElementById('qs-mobile-student-actions');
    const mobileGuestGroup = document.getElementById('qs-mobile-guest-actions');

    if (session && (session.name || session.email)) {
      if (guestGroup) guestGroup.classList.add('hidden');
      if (studentGroup) {
        studentGroup.classList.remove('hidden');
        studentGroup.classList.add('inline-flex');
      }
      if (mobileGuestGroup) mobileGuestGroup.classList.add('hidden');
      if (mobileStudentGroup) mobileStudentGroup.classList.remove('hidden');
      const nameEl = document.getElementById('qs-header-student-name');
      const avatarEl = document.getElementById('qs-header-student-avatar');
      const displayName = session.fullName || session.name || 'Student';
      if (nameEl) nameEl.textContent = displayName;
      if (avatarEl) {
        const parts = displayName.trim().split(/\s+/).filter(Boolean);
        avatarEl.textContent = parts.slice(0, 2).map((p) => p[0].toUpperCase()).join('') || 'QS';
      }
    } else {
      if (guestGroup) guestGroup.classList.remove('hidden');
      if (studentGroup) {
        studentGroup.classList.add('hidden');
        studentGroup.classList.remove('inline-flex');
      }
      if (mobileGuestGroup) mobileGuestGroup.classList.remove('hidden');
      if (mobileStudentGroup) mobileStudentGroup.classList.add('hidden');
    }
  }

  async function logoutStudent(redirectHome) {
    const st = getState();
    st.studentSession = null;
    st.activeQuiz = null;
    saveState(st);
    if (Supa) await Supa.studentSignOut(st.settings);
    updateHeaderSessionUI();
    showToast('Signed out cleanly.', 'info');
    if (redirectHome) {
      window.location.href = resolveAssetUrl('');
    }
  }

  function registerLocalStudentRecord(profile) {
    const st = getState();
    st.students = Array.isArray(st.students) ? st.students : [];
    const idx = st.students.findIndex((s) =>
      (profile.id && s.id === profile.id) ||
      (profile.email && s.email && s.email.toLowerCase() === profile.email.toLowerCase()) ||
      (profile.mobile_number && s.mobile_number === profile.mobile_number)
    );
    const normalized = {
      id: profile.id || `loc_stu_${Date.now()}`,
      full_name: profile.full_name || profile.fullName || profile.name || 'Student',
      email: String(profile.email || '').toLowerCase(),
      mobile_number: profile.mobile_number || profile.phone || '',
      role: 'student',
      account_status: profile.account_status || 'active',
      created_at: profile.created_at || new Date().toISOString(),
      last_login_at: new Date().toISOString(),
    };
    if (idx >= 0) st.students[idx] = { ...st.students[idx], ...normalized };
    else st.students.unshift(normalized);
    saveState(st);
    return normalized;
  }

  async function syncStudentCloudProgress() {
    if (!Supa) return null;
    const st = getState();
    if (!st.studentSession || !st.studentSession.id) return null;
    const res = await Supa.fetchStudentCloudData(st.settings);
    if (!res || !res.ok) return null;

    st.enrollments = st.enrollments || {};
    (res.enrollments || []).forEach((enr) => {
      st.enrollments[enr.course_id] = {
        status: enr.status,
        enrolledAt: enr.enrolled_at,
        completedAt: enr.completed_at,
      };
    });

    st.lessonProgress = st.lessonProgress || {};
    (res.lessonProgress || []).forEach((lp) => {
      st.lessonProgress[lp.course_id] = st.lessonProgress[lp.course_id] || {};
      st.lessonProgress[lp.course_id][lp.lesson_id] = {
        completed: Boolean(lp.completed),
        completedAt: lp.completed_at,
        practicalConfirmed: Boolean(lp.practical_confirmed),
        practiceScore: Number(lp.practice_score || 0),
        practiceTotal: Number(lp.practice_total || 0),
        dayNumber: lp.day_number || null,
      };
    });

    if (Array.isArray(res.attempts) && res.attempts.length > 0) {
      const byId = new Map();
      (st.attempts || []).forEach((a) => byId.set(a.id, a));
      res.attempts.forEach((raw, idx) => {
        const norm = Core.normalizeAttempt({ ...raw, syncedToCloud: true }, idx);
        if (norm) byId.set(norm.id, norm);
      });
      st.attempts = Array.from(byId.values()).sort((a, b) => (Date.parse(b.submittedIso || '') || 0) - (Date.parse(a.submittedIso || '') || 0));
    }

    if (Array.isArray(res.certificates) && res.certificates.length > 0) {
      const certMap = new Map();
      (st.certificates || []).forEach((c) => certMap.set(c.certificate_number, c));
      res.certificates.forEach((c) => certMap.set(c.certificate_number, c));
      st.certificates = Array.from(certMap.values());
    }

    saveState(st);
    return st;
  }

  function initShell() {
    const toggleBtn = document.getElementById('qs-mobile-menu-btn');
    const drawer = document.getElementById('qs-mobile-menu');
    if (toggleBtn && drawer) {
      toggleBtn.addEventListener('click', () => {
        const isHidden = drawer.classList.toggle('hidden');
        toggleBtn.setAttribute('aria-expanded', String(!isHidden));
      });
    }

    const logoutBtn = document.getElementById('qs-header-logout-btn');
    if (logoutBtn) logoutBtn.addEventListener('click', () => logoutStudent(false));
    const mobileLogoutBtn = document.getElementById('qs-mobile-logout-btn');
    if (mobileLogoutBtn) mobileLogoutBtn.addEventListener('click', () => logoutStudent(false));

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeConfirmModal();
    });

    updateHeaderSessionUI();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initShell);
  } else {
    initShell();
  }

  window.QuizSthalShell = {
    getRootPrefix,
    resolveAssetUrl,
    escapeHtml,
    formatDateIN,
    getState,
    saveState,
    showToast,
    openConfirmModal,
    closeConfirmModal,
    loadScriptOnce,
    fetchJson,
    getSiteUrl,
    updateHeaderSessionUI,
    logoutStudent,
    registerLocalStudentRecord,
    syncStudentCloudProgress,
  };
}());
