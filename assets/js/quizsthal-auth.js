(function () {
  'use strict';

  const Core = window.QuizSthalCore;
  const Supa = window.QuizSthalSupabase;
  const Shell = window.QuizSthalShell;

  function switchAuthTab(mode) {
    ['login', 'register', 'forgot'].forEach((m) => {
      const panel = document.getElementById(`auth-panel-${m}`);
      const tab = document.getElementById(`auth-tab-${m}`);
      if (panel) panel.classList.toggle('hidden', m !== mode);
      if (tab) {
        tab.className = m === mode
          ? 'px-4 py-2 rounded-xl text-sm font-semibold bg-indigo-600 text-white'
          : 'px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100';
      }
    });
  }

  function redirectAfterAuth() {
    const params = new URLSearchParams(window.location.search);
    const next = params.get('next');
    if (next && /^[a-z0-9/_=?&-]+$/i.test(next)) {
      window.location.href = Shell.resolveAssetUrl(next.replace(/^\/+/, ''));
    } else {
      window.location.href = Shell.resolveAssetUrl('dashboard/');
    }
  }

  function initAuthPage() {
    const st = Shell.getState();
    const params = new URLSearchParams(window.location.search);
    const initialMode = params.get('mode');
    if (initialMode === 'register' || initialMode === 'forgot') switchAuthTab(initialMode);
    else switchAuthTab('login');

    const alreadyCard = document.getElementById('auth-already-signed-in');
    if (st.studentSession && st.studentSession.email && alreadyCard) {
      alreadyCard.classList.remove('hidden');
      const nameEl = document.getElementById('auth-current-name');
      if (nameEl) nameEl.textContent = st.studentSession.fullName || st.studentSession.name;
    }

    document.querySelectorAll('[data-auth-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchAuthTab(btn.getAttribute('data-auth-tab')));
    });

    const regForm = document.getElementById('student-register-account-form');
    if (regForm) {
      regForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fullName = document.getElementById('reg-full-name').value.trim();
        const email = Core.normalizeEmail(document.getElementById('reg-email').value);
        const mobileNumber = Core.normalizePhone(document.getElementById('reg-mobile').value);
        const password = document.getElementById('reg-password').value;

        if (fullName.length < 2) return Shell.showToast('Please enter your full name (at least 2 characters).', 'error');
        if (!email) return Shell.showToast('Please enter a valid email address.', 'error');
        if (!mobileNumber) return Shell.showToast('Please enter a valid 10-digit mobile number.', 'error');
        if (password.length < 6) return Shell.showToast('Password must be at least 6 characters.', 'error');

        const btn = document.getElementById('reg-submit-btn');
        btn.disabled = true;
        btn.textContent = 'Creating Account...';

        const currentState = Shell.getState();
        const supaCfg = Supa ? Supa.resolveConfig(currentState.settings) : { configured: false };
        let cloudRes = { ok: false };

        if (supaCfg.configured) {
          cloudRes = await Supa.studentRegister({ fullName, email, mobileNumber, password }, currentState.settings);
          if (!cloudRes.ok && cloudRes.status && cloudRes.status < 500) {
            btn.disabled = false;
            btn.textContent = 'Create Student Account';
            return Shell.showToast(cloudRes.error || 'Registration failed.', 'error');
          }
        }

        const profile = (cloudRes && cloudRes.profile) || {
          id: `loc_${Date.now()}`,
          full_name: fullName,
          email,
          mobile_number: mobileNumber,
          role: 'student',
          account_status: 'active',
          created_at: new Date().toISOString(),
        };

        Shell.registerLocalStudentRecord(profile);

        if (cloudRes && cloudRes.requiresEmailConfirm) {
          btn.disabled = false;
          btn.textContent = 'Create Student Account';
          Shell.showToast('Account created! Please check your email inbox to confirm, then log in.', 'success');
          switchAuthTab('login');
          return;
        }

        currentState.studentSession = {
          id: profile.id,
          name: profile.full_name,
          fullName: profile.full_name,
          email: profile.email,
          phone: profile.mobile_number,
          mobileNumber: profile.mobile_number,
          role: 'student',
          accountStatus: 'active',
          accessToken: cloudRes.session ? cloudRes.session.access_token : '',
          refreshToken: cloudRes.session ? cloudRes.session.refresh_token : '',
          expiresAt: cloudRes.session ? cloudRes.session.expires_at : 0,
          loggedInAt: new Date().toISOString(),
        };
        Shell.saveState(currentState);
        Shell.updateHeaderSessionUI();
        await Shell.syncStudentCloudProgress();
        Shell.showToast('Registration successful! Welcome to QuizSthal.', 'success');
        redirectAfterAuth();
      });
    }

    const loginForm = document.getElementById('student-login-form');
    if (loginForm) {
      loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = Core.normalizeEmail(document.getElementById('login-email').value);
        const password = document.getElementById('login-password').value;
        if (!email || !password) return Shell.showToast('Enter your email and password.', 'error');

        const btn = document.getElementById('login-submit-btn');
        btn.disabled = true;
        btn.textContent = 'Signing In...';

        const currentState = Shell.getState();
        const supaCfg = Supa ? Supa.resolveConfig(currentState.settings) : { configured: false };
        if (supaCfg.configured) {
          const res = await Supa.studentSignIn({ email, password }, currentState.settings);
          if (res.ok && res.profile) {
            Shell.registerLocalStudentRecord(res.profile);
            currentState.studentSession = {
              id: res.profile.id,
              name: res.profile.full_name,
              fullName: res.profile.full_name,
              email: res.profile.email,
              phone: res.profile.mobile_number || '',
              mobileNumber: res.profile.mobile_number || '',
              role: 'student',
              accountStatus: res.profile.account_status || 'active',
              accessToken: res.session.access_token,
              refreshToken: res.session.refresh_token,
              expiresAt: res.session.expires_at,
              loggedInAt: new Date().toISOString(),
            };
            Shell.saveState(currentState);
            Shell.updateHeaderSessionUI();
            await Shell.syncStudentCloudProgress();
            Shell.showToast(`Welcome back, ${res.profile.full_name}!`, 'success');
            redirectAfterAuth();
            return;
          }
          if (res.reason !== 'network_error') {
            btn.disabled = false;
            btn.textContent = 'Login to QuizSthal';
            return Shell.showToast(res.error || 'Invalid email or password.', 'error');
          }
        }

        // Offline local fallback matching previously registered local profile
        const localMatch = (currentState.students || []).find((s) => s.email && s.email.toLowerCase() === email);
        if (!localMatch) {
          btn.disabled = false;
          btn.textContent = 'Login to QuizSthal';
          return Shell.showToast('Account not found. Please register a new student account.', 'error');
        }
        if (localMatch.account_status === 'suspended') {
          btn.disabled = false;
          btn.textContent = 'Login to QuizSthal';
          return Shell.showToast('This account is suspended.', 'error');
        }
        currentState.studentSession = {
          id: localMatch.id,
          name: localMatch.full_name,
          fullName: localMatch.full_name,
          email: localMatch.email,
          phone: localMatch.mobile_number || '',
          mobileNumber: localMatch.mobile_number || '',
          role: 'student',
          accountStatus: 'active',
          loggedInAt: new Date().toISOString(),
        };
        Shell.saveState(currentState);
        Shell.updateHeaderSessionUI();
        Shell.showToast(`Welcome back, ${localMatch.full_name}!`, 'success');
        redirectAfterAuth();
      });
    }

    const forgotForm = document.getElementById('student-forgot-form');
    if (forgotForm) {
      forgotForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = Core.normalizeEmail(document.getElementById('forgot-email').value);
        if (!email) return Shell.showToast('Enter a valid email address.', 'error');
        const currentState = Shell.getState();
        const res = Supa ? await Supa.studentForgotPassword(email, currentState.settings) : { ok: false };
        if (res.ok) {
          Shell.showToast('Password reset link sent to your email!', 'success');
        } else {
          Shell.showToast(res.error || 'Password reset requires active cloud connection.', 'warning');
        }
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initAuthPage);
  else initAuthPage();
}());
