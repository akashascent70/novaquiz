(function () {
  'use strict';

  const Core = window.NovaQuizCore;
  const Supa = window.NovaQuizSupabase;
  const DEFAULT_IT_QUESTIONS = Array.isArray(window.NOVAQUIZ_IT_QUESTIONS) ? window.NOVAQUIZ_IT_QUESTIONS : [];

  if (!Core) {
    throw new Error('NovaQuizCore must be loaded before novaquiz-app.js');
  }

  let appData = null;
  let currentView = 'view-student-register';
  let currentAdminTab = 'overview';
  let isAdminLoggedIn = false;
  let quizTimerInterval = null;
  let lastResultAttempt = null;
  let confirmCallback = null;
  let hiddenAtTs = null;
  let historyGuardPushed = false;
  let resultReviewFilter = 'all';
  let originalDocTitle = document.title;
  let initialCloudSyncPromise = null;
  let isInitialCloudSyncPending = false;
  const cloudBankSyncMap = { it: false, soft: false, tailoring: false };

  function persistState() {
    if (!appData) return;
    appData.courseBanks = appData.courseBanks || { it: [], soft: [], tailoring: [] };
    appData.bankUpdatedAt = appData.bankUpdatedAt || { it: '', soft: '', tailoring: '' };
    appData.courseBanks[appData.selectedCourse] = appData.questions;
    try {
      localStorage.setItem(Core.STORAGE_KEY, JSON.stringify(appData));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(message, type) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    const styles = {
      success: 'bg-emerald-600 text-white',
      error: 'bg-rose-600 text-white',
      warning: 'bg-amber-600 text-white',
      info: 'bg-slate-900 text-white',
    };
    toast.setAttribute('role', 'status');
    toast.className = `pointer-events-auto px-4 py-3 rounded-xl shadow-lg text-sm font-medium flex items-center justify-between gap-3 fade-in ${styles[type] || styles.info}`;
    toast.innerHTML = `<span>${escapeHtml(message)}</span>`;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.25s ease';
      setTimeout(() => toast.remove(), 260);
    }, 3200);
  }

  function openConfirmModal(title, message, okLabel, isDanger, onConfirm) {
    const modal = document.getElementById('confirm-modal');
    if (!modal) return;
    document.getElementById('confirm-title').textContent = title;
    document.getElementById('confirm-message').textContent = message;
    const okBtn = document.getElementById('confirm-ok-btn');
    okBtn.textContent = okLabel || 'Confirm';
    okBtn.className = isDanger
      ? 'px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold'
      : 'px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold';
    confirmCallback = onConfirm;
    modal.classList.remove('hidden');
  }

  function closeConfirmModal() {
    const modal = document.getElementById('confirm-modal');
    if (modal) modal.classList.add('hidden');
    confirmCallback = null;
  }

  function setButtonStyles(btn, active) {
    if (!btn) return;
    btn.className = active
      ? 'inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors bg-indigo-600 text-white shadow-sm'
      : 'inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors text-slate-700 hover:bg-slate-100 border border-slate-200';
  }

  function showView(viewId) {
    currentView = viewId;
    const views = [
      'view-student-register',
      'view-student-quiz',
      'view-student-result',
      'view-student-activity',
      'view-admin-login',
      'view-admin-dashboard',
    ];
    views.forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.classList.toggle('hidden', id !== viewId);
    });

    const seoSection = document.getElementById('home-seo-showcase');
    if (seoSection) {
      seoSection.classList.toggle('hidden', viewId !== 'view-student-register');
    }

    const isQuizOrReg = viewId === 'view-student-register' || viewId === 'view-student-quiz' || viewId === 'view-student-result';
    const isActivity = viewId === 'view-student-activity';
    const isAdmin = viewId === 'view-admin-login' || viewId === 'view-admin-dashboard';

    setButtonStyles(document.getElementById('nav-student-btn'), isQuizOrReg);
    setButtonStyles(document.getElementById('nav-activity-btn'), isActivity);
    setButtonStyles(document.getElementById('nav-admin-btn'), isAdmin);

    updateHeaderStudentSessionUI();
  }

  function getInitials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'ST';
    return parts.slice(0, 2).map((w) => w[0].toUpperCase()).join('');
  }

  function updateHeaderStudentSessionUI() {
    const pill = document.getElementById('header-student-pill');
    const mobileLogout = document.getElementById('mobile-student-logout-wrap');
    const session = appData && appData.studentSession;
    if (!pill) return;

    if (session && session.name && session.phone) {
      pill.classList.remove('hidden');
      pill.classList.add('inline-flex');
      const avatarEl = document.getElementById('header-student-avatar');
      const nameEl = document.getElementById('header-student-name');
      const phoneEl = document.getElementById('header-student-phone');
      if (avatarEl) avatarEl.textContent = getInitials(session.name);
      if (nameEl) nameEl.textContent = session.name;
      if (phoneEl) phoneEl.textContent = session.phone;
      if (mobileLogout) mobileLogout.classList.remove('hidden');
    } else {
      pill.classList.add('hidden');
      pill.classList.remove('inline-flex');
      if (mobileLogout) mobileLogout.classList.add('hidden');
    }
  }

  function getTopics(questionsList) {
    const list = Array.isArray(questionsList) ? questionsList : appData.questions;
    const set = new Set();
    list.forEach((q) => {
      if (q.topic && q.topic.trim()) set.add(q.topic.trim());
    });
    return Array.from(set).sort();
  }

  function selectCourse(courseId) {
    const safeCourse = Core.normalizeCourseId(courseId);
    if (appData.selectedCourse !== safeCourse) {
      appData.courseBanks[appData.selectedCourse] = appData.questions;
      appData.selectedCourse = safeCourse;
      appData.questions = Array.isArray(appData.courseBanks[safeCourse]) ? appData.courseBanks[safeCourse] : [];
      persistState();
    }
    const studentSelect = document.getElementById('reg-course');
    const adminSelect = document.getElementById('admin-course-selector');
    if (studentSelect) studentSelect.value = safeCourse;
    if (adminSelect) adminSelect.value = safeCourse;
    syncRegistrationAndBrandingUI();
    renderAdminCourseCards();
    if (document.getElementById('admin-questions-list') && currentView === 'view-admin-dashboard') {
      renderAdminQuestions();
    }
  }

  function syncRegistrationAndBrandingUI() {
    const s = appData.settings;
    const centerLabel = document.getElementById('header-center-attribution');
    if (centerLabel) centerLabel.textContent = `Powered by ${s.centerName}`;
    const heroSubtitle = document.getElementById('hero-center-subtitle');
    if (heroSubtitle) heroSubtitle.textContent = s.subtitle;
    const footerAttribution = document.getElementById('footer-center-text');
    if (footerAttribution) footerAttribution.textContent = `NovaQuiz — Powered by ${s.centerName}`;

    const avail = appData.questions.length;
    const maxQ = Core.getEffectiveQuestionCount(s, avail);
    const courseLabel = Core.COURSE_LABELS[appData.selectedCourse] || 'IT Skills';
    const syncingEmpty = avail === 0 && isInitialCloudSyncPending;

    const courseStatus = document.getElementById('course-bank-status');
    if (courseStatus) {
      if (avail > 0) {
        courseStatus.textContent = `${courseLabel}: ${avail} questions ready for practice.`;
      } else if (syncingEmpty) {
        courseStatus.textContent = `${courseLabel}: Loading uploaded questions from cloud...`;
      } else {
        courseStatus.textContent = `${courseLabel}: This course has no uploaded questions yet.`;
      }
    }

    const qCountEl = document.getElementById('info-q-count');
    const timeEl = document.getElementById('info-time-limit');
    const passEl = document.getElementById('info-pass-mark');
    const summaryEl = document.getElementById('reg-quiz-summary');
    if (qCountEl) qCountEl.textContent = String(maxQ);
    if (timeEl) timeEl.textContent = `${s.timerMinutes} min`;
    if (passEl) passEl.textContent = `${s.passPercent}%`;
    if (summaryEl) {
      if (avail > 0) {
        summaryEl.textContent = `${maxQ} Questions • ${s.timerMinutes} Mins`;
      } else if (syncingEmpty) {
        summaryEl.textContent = 'Syncing Questions...';
      } else {
        summaryEl.textContent = 'Question Bank Empty';
      }
    }

    const emptyNotice = document.getElementById('empty-quiz-notice');
    const startBtn = document.getElementById('btn-start-quiz');
    if (emptyNotice) emptyNotice.classList.toggle('hidden', avail > 0 || syncingEmpty);
    if (startBtn) startBtn.disabled = avail === 0 && !syncingEmpty;

    // Student Session & Unfinished Quiz Banner state
    const session = appData.studentSession;
    const guestFields = document.getElementById('student-guest-fields');
    const signedInCard = document.getElementById('student-signedin-card');
    const nameInput = document.getElementById('reg-name');
    const phoneInput = document.getElementById('reg-phone');
    const startLabel = document.getElementById('btn-start-quiz-label');

    if (session && session.name && session.phone) {
      if (guestFields) guestFields.classList.add('hidden');
      if (signedInCard) signedInCard.classList.remove('hidden');
      if (nameInput) {
        nameInput.required = false;
        nameInput.value = session.name;
      }
      if (phoneInput) {
        phoneInput.required = false;
        phoneInput.value = session.phone;
      }
      if (startLabel) startLabel.textContent = 'Start Selected Quiz';

      const summary = Core.computeStudentActivitySummary(appData.attempts, session.phone, Core.getLocalDateStr());
      const signedNameEl = document.getElementById('signedin-student-name');
      const signedPhoneEl = document.getElementById('signedin-student-phone');
      const signedMetaEl = document.getElementById('signedin-activity-meta');
      if (signedNameEl) signedNameEl.textContent = session.name;
      if (signedPhoneEl) signedPhoneEl.textContent = session.phone;
      if (signedMetaEl) {
        signedMetaEl.textContent = `Today: ${summary.todayStats.quizzesCompleted} quiz${summary.todayStats.quizzesCompleted === 1 ? '' : 'zes'} • Streak: ${summary.streak.currentStreak} day${summary.streak.currentStreak === 1 ? '' : 's'}`;
      }
    } else {
      if (guestFields) guestFields.classList.remove('hidden');
      if (signedInCard) signedInCard.classList.add('hidden');
      if (nameInput) nameInput.required = true;
      if (phoneInput) phoneInput.required = true;
      if (startLabel) startLabel.textContent = 'Register & Start Quiz';
    }

    renderResumeQuizCard();
    updateHeaderStudentSessionUI();
  }

  function renderResumeQuizCard() {
    const card = document.getElementById('resume-quiz-banner');
    if (!card) return;
    const saved = Core.restoreActiveQuizState(appData.activeQuiz);
    if (!saved) {
      card.classList.add('hidden');
      return;
    }
    card.classList.remove('hidden');
    const answered = saved.answers.filter((a) => a !== null).length;
    const marked = saved.markedForReview.filter(Boolean).length;
    const mins = Math.floor(saved.remainingSeconds / 60);
    const secs = saved.remainingSeconds % 60;
    const timeStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    const courseName = Core.COURSE_LABELS[saved.course] || saved.course;

    const meta = document.getElementById('resume-quiz-meta');
    if (meta) {
      meta.textContent = `${courseName} • Question ${saved.currentIndex + 1} of ${saved.questions.length} • ${answered} answered • ${marked} marked • ${timeStr} left`;
    }
  }

  // ==================== QUIZ ENGINE & ANTI-DROP ====================
  function pushQuizHistoryGuard() {
    if (historyGuardPushed) return;
    try {
      window.history.pushState({ novaquizGuard: true }, '', window.location.href);
      historyGuardPushed = true;
    } catch {
      // Ignore History API errors on restricted origins
    }
  }

  function mountActiveQuizView() {
    const qState = appData.activeQuiz;
    if (!qState) return;
    const avatar = document.getElementById('quiz-student-avatar');
    const nameEl = document.getElementById('quiz-student-name');
    const metaEl = document.getElementById('quiz-student-meta');
    if (avatar) avatar.textContent = getInitials(qState.student.name);
    if (nameEl) nameEl.textContent = qState.student.name;
    if (metaEl) metaEl.textContent = `${Core.COURSE_LABELS[qState.course] || 'IT Skills'} • ${qState.student.phone}`;

    const backAlert = document.getElementById('quiz-back-guard-alert');
    if (backAlert) backAlert.classList.add('hidden');

    pushQuizHistoryGuard();
    showView('view-student-quiz');
    renderQuizQuestion();
    startQuizTimer();
  }

  function startQuiz(studentInfo) {
    const pool = appData.questions || [];
    if (pool.length === 0) {
      showToast('No questions available in this course bank yet.', 'error');
      return;
    }
    const cleanPhone = Core.normalizePhone(studentInfo.phone);
    if (!studentInfo.name.trim() || !cleanPhone) {
      showToast('Please enter a valid name and 10-digit mobile number.', 'error');
      return;
    }

    appData.studentSession = {
      name: studentInfo.name.trim(),
      phone: cleanPhone,
      loggedInAt: new Date().toISOString(),
    };
    appData.activeQuiz = Core.createActiveQuizState({
      student: appData.studentSession,
      courseId: appData.selectedCourse,
      questionPool: pool,
      settings: appData.settings,
    });
    persistState();
    mountActiveQuizView();
  }

  function resumeSavedQuiz() {
    const restored = Core.restoreActiveQuizState(appData.activeQuiz);
    if (!restored) {
      appData.activeQuiz = null;
      persistState();
      renderResumeQuizCard();
      showToast('No valid unfinished quiz found.', 'info');
      return;
    }
    appData.activeQuiz = restored;
    if (!appData.studentSession) {
      appData.studentSession = {
        name: restored.student.name,
        phone: restored.student.phone,
        loggedInAt: new Date().toISOString(),
      };
    }
    persistState();
    mountActiveQuizView();
  }

  function pauseActiveQuizToHome() {
    clearInterval(quizTimerInterval);
    quizTimerInterval = null;
    if (appData.activeQuiz) {
      appData.activeQuiz.lastSavedTimestamp = Date.now();
      persistState();
    }
    syncRegistrationAndBrandingUI();
    showView('view-student-register');
    showToast('Quiz paused & auto-saved. You can resume anytime!', 'info');
  }

  function startQuizTimer() {
    clearInterval(quizTimerInterval);
    updateTimerDisplay();
    quizTimerInterval = setInterval(() => {
      if (!appData.activeQuiz || currentView !== 'view-student-quiz') {
        clearInterval(quizTimerInterval);
        quizTimerInterval = null;
        return;
      }
      const { activeQuiz: updated, expired } = Core.tickActiveQuizTimer(appData.activeQuiz);
      appData.activeQuiz = updated;
      persistState();
      updateTimerDisplay();
      if (expired) {
        clearInterval(quizTimerInterval);
        quizTimerInterval = null;
        showToast('Time is up! Your quiz has been auto-submitted.', 'info');
        finishQuiz();
      }
    }, 1000);
  }

  function updateTimerDisplay() {
    const qState = appData.activeQuiz;
    if (!qState) return;
    const sec = Math.max(0, Number(qState.remainingSeconds || 0));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    const displayEl = document.getElementById('quiz-timer-display');
    const boxEl = document.getElementById('quiz-timer-box');
    if (displayEl) displayEl.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    if (boxEl) {
      boxEl.className = sec <= 60
        ? 'inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-rose-50 border border-rose-300 text-rose-700 font-bold text-sm animate-pulse'
        : 'inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 font-bold text-sm';
    }
  }

  function renderQuizQuestion() {
    const qState = appData.activeQuiz;
    if (!qState) return;
    const idx = qState.currentIndex;
    const total = qState.questions.length;
    const q = qState.questions[idx];
    const chosen = qState.answers[idx];
    const isMarked = Boolean(qState.markedForReview[idx]);

    document.getElementById('quiz-progress-text').textContent = `Question ${idx + 1} of ${total}`;
    document.getElementById('quiz-topic-badge').textContent = q.topic || 'General';
    document.getElementById('quiz-progress-bar').style.width = `${Math.round(((idx + 1) / total) * 100)}%`;
    document.getElementById('quiz-question-text').textContent = `${idx + 1}. ${q.prompt}`;

    const markBtn = document.getElementById('quiz-mark-review-btn');
    if (markBtn) {
      markBtn.setAttribute('aria-pressed', String(isMarked));
      markBtn.className = isMarked
        ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-300 transition-colors'
        : 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 border border-slate-200 transition-colors';
      const markLabel = document.getElementById('quiz-mark-review-label');
      if (markLabel) markLabel.textContent = isMarked ? 'Marked for Review' : 'Mark for Review';
    }

    const letters = ['A', 'B', 'C', 'D'];
    document.getElementById('quiz-options-container').innerHTML = q.choices.map((opt, i) => {
      const isSelected = chosen === i;
      return `
        <button type="button" data-option-idx="${i}" aria-pressed="${isSelected}" class="option-card w-full text-left p-4 rounded-xl border-2 flex items-center gap-3.5 ${isSelected ? 'selected' : 'border-slate-200 bg-white'}">
          <span class="w-8 h-8 rounded-lg flex items-center justify-center font-bold text-sm shrink-0 ${isSelected ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700'}">${letters[i]}</span>
          <span class="text-sm sm:text-base font-medium text-slate-800">${escapeHtml(opt)}</span>
        </button>
      `;
    }).join('');

    document.getElementById('quiz-prev-btn').disabled = idx === 0;
    document.getElementById('quiz-next-label').textContent = idx === total - 1 ? 'Submit Quiz' : 'Next';
    renderPalette();
  }

  function renderPalette() {
    const qState = appData.activeQuiz;
    if (!qState) return;
    const total = qState.questions.length;
    const answeredCount = qState.answers.filter((a) => a !== null).length;
    const markedCount = qState.markedForReview.filter(Boolean).length;
    const countEl = document.getElementById('palette-answered-count');
    if (countEl) {
      countEl.textContent = `${answeredCount}/${total} Answered • ${markedCount} Marked`;
    }

    document.getElementById('quiz-palette-grid').innerHTML = qState.questions.map((_, i) => {
      const isCurrent = i === qState.currentIndex;
      const isAnswered = qState.answers[i] !== null;
      const isMarked = Boolean(qState.markedForReview[i]);

      let cls = 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200';
      if (isCurrent) {
        cls = 'bg-indigo-600 text-white border-indigo-600 ring-2 ring-indigo-300';
      } else if (isAnswered && isMarked) {
        cls = 'bg-emerald-500 text-white border-amber-400 ring-2 ring-amber-300';
      } else if (isMarked) {
        cls = 'bg-amber-100 text-amber-900 border-amber-400';
      } else if (isAnswered) {
        cls = 'bg-emerald-500 text-white border-emerald-500';
      }

      const stateLabel = [
        `Question ${i + 1}`,
        isCurrent ? 'current' : '',
        isAnswered ? 'answered' : 'unanswered',
        isMarked ? 'marked for review' : '',
      ].filter(Boolean).join(', ');

      return `<button type="button" data-palette-idx="${i}" aria-label="${escapeHtml(stateLabel)}" ${isCurrent ? 'aria-current="step"' : ''} class="relative h-8 rounded-lg border text-xs font-bold transition-all ${cls}">${i + 1}${isMarked ? '<span class="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-amber-500 border border-white"></span>' : ''}</button>`;
    }).join('');
  }

  function promptSubmitQuiz() {
    const qState = appData.activeQuiz;
    if (!qState) return;
    const unanswered = qState.answers.filter((a) => a === null).length;
    const marked = qState.markedForReview.filter(Boolean).length;
    const parts = [];
    if (unanswered > 0) parts.push(`${unanswered} unanswered`);
    if (marked > 0) parts.push(`${marked} marked for review`);
    const msg = parts.length > 0
      ? `You still have ${parts.join(' and ')} questions. Submit your quiz now?`
      : 'You have answered all questions. Ready to submit your quiz?';
    openConfirmModal('Submit Quiz?', msg, 'Yes, Submit', false, finishQuiz);
  }

  function launchCelebration() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const canvas = document.createElement('canvas');
    canvas.className = 'fixed inset-0 pointer-events-none z-50';
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    document.body.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      canvas.remove();
      return;
    }
    const colors = ['#4f46e5', '#10b981', '#f59e0b', '#0ea5e9', '#ec4899'];
    const particles = Array.from({ length: 65 }, () => ({
      x: canvas.width * (0.25 + Math.random() * 0.5),
      y: canvas.height * 0.5,
      vx: (Math.random() - 0.5) * 10,
      vy: -Math.random() * 11 - 3,
      size: 4 + Math.random() * 5,
      color: colors[Math.floor(Math.random() * colors.length)],
      alpha: 1,
    }));
    let frames = 0;
    function step() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      particles.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.28;
        p.alpha = Math.max(0, p.alpha - 0.015);
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, p.size, p.size * 0.65);
      });
      frames += 1;
      if (frames < 75) requestAnimationFrame(step);
      else canvas.remove();
    }
    requestAnimationFrame(step);
  }

  async function finishQuiz() {
    const qState = appData.activeQuiz;
    if (!qState) return;
    clearInterval(quizTimerInterval);
    quizTimerInterval = null;

    const attempt = Core.evaluateQuizAttempt({
      student: qState.student,
      courseId: qState.course,
      questions: qState.questions,
      answers: qState.answers,
      markedForReview: qState.markedForReview,
      passPercent: appData.settings.passPercent,
      totalSeconds: qState.totalSeconds,
      remainingSeconds: qState.remainingSeconds,
      now: new Date(),
    });

    appData.attempts.unshift(attempt);
    appData.activeQuiz = null;
    historyGuardPushed = false;
    persistState();

    lastResultAttempt = attempt;
    resultReviewFilter = 'all';
    renderResultView(attempt);
    showView('view-student-result');
    syncRegistrationAndBrandingUI();

    if (attempt.passed) {
      launchCelebration();
    }

    if (Supa) {
      const syncRes = await Supa.submitAttempt(attempt, appData.settings);
      if (syncRes && syncRes.synced) {
        attempt.syncedToCloud = true;
        persistState();
      }
    }
  }

  function buildAnswerReviewHtml(answers, filterMode) {
    const letters = ['A', 'B', 'C', 'D'];
    const list = (answers || []).map((item, idx) => ({ item, idx })).filter(({ item }) => {
      if (filterMode === 'wrong') return item.selected !== item.correctIndex;
      if (filterMode === 'marked') return Boolean(item.marked);
      return true;
    });

    if (list.length === 0) {
      return '<p class="text-sm text-slate-500 py-4 text-center">No questions match this filter.</p>';
    }

    return list.map(({ item, idx }) => {
      const isCorrect = item.selected === item.correctIndex;
      const selectedText = item.selected !== null && item.selected !== undefined && item.choices[item.selected] !== undefined
        ? `${letters[item.selected]}. ${escapeHtml(item.choices[item.selected])}`
        : 'Not Answered';
      const correctText = `${letters[item.correctIndex]}. ${escapeHtml(item.choices[item.correctIndex])}`;
      return `
        <div class="p-4 rounded-xl border ${isCorrect ? 'border-emerald-200 bg-emerald-50/40' : 'border-rose-200 bg-rose-50/40'}">
          <div class="flex items-start justify-between gap-3 mb-2">
            <div class="font-semibold text-sm text-slate-900">
              ${idx + 1}. ${escapeHtml(item.prompt)}
              ${item.marked ? '<span class="ml-1.5 inline-block px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[11px] font-bold">Marked</span>' : ''}
            </div>
            <span class="shrink-0 px-2 py-0.5 rounded-md text-xs font-bold ${isCorrect ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}">${isCorrect ? 'Correct' : 'Wrong'}</span>
          </div>
          <div class="text-xs space-y-1">
            <div class="${isCorrect ? 'text-emerald-700 font-semibold' : 'text-rose-700 font-semibold'}">Your Answer: ${selectedText}</div>
            ${!isCorrect ? `<div class="text-emerald-700 font-semibold">Correct Answer: ${correctText}</div>` : ''}
          </div>
        </div>
      `;
    }).join('');
  }

  function renderResultView(attempt) {
    if (!attempt) return;
    const iconBox = document.getElementById('result-badge-icon');
    const pill = document.getElementById('result-status-pill');
    const headline = document.getElementById('result-headline');
    const subline = document.getElementById('result-subline');

    if (attempt.passed) {
      iconBox.className = 'w-16 h-16 rounded-2xl mx-auto mb-4 flex items-center justify-center bg-emerald-100 text-emerald-600';
      iconBox.innerHTML = '<svg class="w-8 h-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>';
      pill.className = 'inline-flex items-center px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-emerald-100 text-emerald-700 mb-2';
      pill.textContent = 'PASSED';
      headline.textContent = `Congratulations, ${attempt.studentName}!`;
    } else {
      iconBox.className = 'w-16 h-16 rounded-2xl mx-auto mb-4 flex items-center justify-center bg-amber-100 text-amber-600';
      iconBox.innerHTML = '<svg class="w-8 h-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>';
      pill.className = 'inline-flex items-center px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-rose-100 text-rose-700 mb-2';
      pill.textContent = 'NEEDS PRACTICE';
      headline.textContent = `Good Effort, ${attempt.studentName}!`;
    }

    if (subline) {
      subline.textContent = `${attempt.course} • Completed in ${Core.formatDuration(attempt.durationSeconds)} • Saved to My Daily Activity`;
    }

    document.getElementById('res-score').textContent = `${attempt.score} / ${attempt.total}`;
    document.getElementById('res-percent').textContent = `${attempt.percentage}%`;
    document.getElementById('res-correct').textContent = String(attempt.score);
    document.getElementById('res-wrong').textContent = String(attempt.total - attempt.score);

    // Topic breakdown
    const breakdown = Array.isArray(attempt.topicBreakdown) && attempt.topicBreakdown.length > 0
      ? attempt.topicBreakdown
      : Core.buildTopicBreakdown(attempt.answers || []);
    const topicContainer = document.getElementById('result-topic-breakdown');
    if (topicContainer) {
      topicContainer.innerHTML = breakdown.map((t) => `
        <div>
          <div class="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1">
            <span>${escapeHtml(t.topic)}</span>
            <span>${t.correct}/${t.total} (${t.percentage}%)</span>
          </div>
          <div class="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
            <div class="h-full ${t.percentage >= Number(appData.settings.passPercent || 40) ? 'bg-emerald-500' : 'bg-amber-500'} rounded-full" style="width:${t.percentage}%"></div>
          </div>
        </div>
      `).join('');
    }

    updateResultReviewList();
  }

  function updateResultReviewList() {
    if (!lastResultAttempt) return;
    document.querySelectorAll('[data-review-filter]').forEach((btn) => {
      const active = btn.getAttribute('data-review-filter') === resultReviewFilter;
      btn.className = active
        ? 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white'
        : 'px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 border border-slate-200';
    });
    document.getElementById('result-review-list').innerHTML = buildAnswerReviewHtml(lastResultAttempt.answers, resultReviewFilter);
  }

  function openCertificateModal(attempt) {
    if (!attempt) return;
    lastResultAttempt = attempt;
    document.getElementById('cert-center-name').textContent = appData.settings.centerName;
    document.getElementById('cert-id-badge').textContent = `Certificate ID: ${attempt.id}`;
    document.getElementById('cert-student-name').textContent = attempt.studentName;
    document.getElementById('cert-details-line').textContent = `Course: ${attempt.course || 'IT Skills'} • Mobile: ${attempt.phone}`;
    document.getElementById('cert-score').textContent = `${attempt.score} / ${attempt.total}`;
    document.getElementById('cert-percent').textContent = `${attempt.percentage}%`;
    const stEl = document.getElementById('cert-status');
    stEl.textContent = attempt.passed ? 'PASS' : 'NEEDS PRACTICE';
    stEl.className = attempt.passed ? 'text-lg font-bold text-emerald-600' : 'text-lg font-bold text-rose-600';
    document.getElementById('cert-date').textContent = `Date: ${attempt.submittedAt}`;
    document.getElementById('certificate-modal').classList.remove('hidden');
  }

  function openAnswerSheetModal(attempt) {
    if (!attempt) return;
    document.getElementById('sheet-modal-title').textContent = `${attempt.studentName} — Answer Sheet`;
    document.getElementById('sheet-modal-meta').textContent = `Course: ${attempt.course || 'IT Skills'} • Mobile: ${attempt.phone} • Score: ${attempt.score}/${attempt.total} (${attempt.percentage}%) • ${attempt.submittedAt}`;
    document.getElementById('sheet-modal-body').innerHTML = buildAnswerReviewHtml(attempt.answers || [], 'all');
    document.getElementById('sheet-modal').classList.remove('hidden');
  }

  // ==================== STUDENT DAILY ACTIVITY TRACKER ====================
  function renderStudentActivityDashboard() {
    const session = appData.studentSession;
    const guestGate = document.getElementById('activity-guest-gate');
    const contentWrap = document.getElementById('activity-dashboard-content');

    if (!session || !session.phone) {
      if (guestGate) guestGate.classList.remove('hidden');
      if (contentWrap) contentWrap.classList.add('hidden');
      return;
    }

    if (guestGate) guestGate.classList.add('hidden');
    if (contentWrap) contentWrap.classList.remove('hidden');

    const todayStr = Core.getLocalDateStr();
    const summary = Core.computeStudentActivitySummary(appData.attempts, session.phone, todayStr, 14);

    document.getElementById('act-student-heading').textContent = `${session.name}'s Daily Activity`;
    document.getElementById('act-student-subheading').textContent = `Mobile ID: ${session.phone} • ${summary.overallStats.quizzesCompleted} total quizzes completed`;

    document.getElementById('act-streak-count').textContent = `${summary.streak.currentStreak} Day${summary.streak.currentStreak === 1 ? '' : 's'}`;
    document.getElementById('act-longest-streak').textContent = `Best streak: ${summary.streak.longestStreak} day${summary.streak.longestStreak === 1 ? '' : 's'}`;
    document.getElementById('act-streak-hint').textContent = summary.streak.hasCompletedToday
      ? 'Today’s practice is recorded! Streak active.'
      : 'Complete a quiz today to extend your streak.';

    document.getElementById('act-today-quizzes').textContent = String(summary.todayStats.quizzesCompleted);
    document.getElementById('act-today-questions').textContent = String(summary.todayStats.questionsPracticed);
    document.getElementById('act-today-avg').textContent = `${summary.todayStats.averageScorePercent}%`;
    document.getElementById('act-today-time').textContent = Core.formatDuration(summary.todayStats.timeSpentSeconds);

    // 14-Day Calendar Strip
    const calGrid = document.getElementById('act-calendar-grid');
    if (calGrid) {
      calGrid.innerHTML = summary.calendar.map((day) => {
        const dt = new Date(`${day.date}T12:00:00`);
        const label = dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
        const isToday = day.date === todayStr;
        let bg = 'bg-slate-50 border-slate-200 text-slate-600';
        if (day.count >= 2) bg = 'bg-emerald-500 border-emerald-600 text-white';
        else if (day.count === 1) bg = 'bg-indigo-600 border-indigo-700 text-white';
        return `
          <div class="rounded-xl border p-2 text-center ${bg} ${isToday ? 'ring-2 ring-amber-400' : ''}" title="${escapeHtml(`${day.date}: ${day.count} quiz(zes), avg ${day.avgPercent}%`)}">
            <div class="text-[10px] font-semibold opacity-90">${escapeHtml(label)}</div>
            <div class="text-sm font-extrabold mt-0.5">${day.count}</div>
          </div>
        `;
      }).join('');
    }

    // Date-wise history log
    const historyEl = document.getElementById('act-history-list');
    if (historyEl) {
      if (summary.historyByDate.length === 0) {
        historyEl.innerHTML = '<div class="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-500">No completed quizzes yet for this mobile number. Start your first NovaQuiz practice test to track your streak!</div>';
      } else {
        historyEl.innerHTML = summary.historyByDate.map((group) => {
          const dt = new Date(`${group.date}T12:00:00`);
          const heading = group.date === todayStr
            ? `Today (${group.date})`
            : dt.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
          const cards = group.attempts.map((a) => `
            <div class="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border border-slate-200 bg-white">
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="font-bold text-sm text-slate-900">${escapeHtml(a.course || 'IT Skills')}</span>
                  <span class="px-2 py-0.5 rounded-full text-[11px] font-bold ${a.passed ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}">${a.passed ? 'PASS' : 'FAIL'}</span>
                </div>
                <div class="text-xs text-slate-500 mt-1">
                  Score: <strong class="text-slate-800">${a.score}/${a.total} (${a.percentage}%)</strong> • Time: ${Core.formatDuration(a.durationSeconds)} • ${escapeHtml(a.submittedAt)}
                </div>
              </div>
              <div class="flex items-center gap-2 shrink-0">
                <button type="button" data-act-review="${escapeHtml(a.id)}" class="px-3 py-1.5 rounded-lg border border-indigo-200 text-indigo-700 hover:bg-indigo-50 text-xs font-semibold">Review Answers</button>
                <button type="button" data-act-cert="${escapeHtml(a.id)}" class="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold">Certificate</button>
              </div>
            </div>
          `).join('');
          return `
            <div class="space-y-2.5">
              <h4 class="text-xs font-bold uppercase tracking-wider text-slate-500">${escapeHtml(heading)}</h4>
              <div class="space-y-2.5">${cards}</div>
            </div>
          `;
        }).join('');
      }
    }
  }

  function logoutStudentSession() {
    const performLogout = () => {
      clearInterval(quizTimerInterval);
      quizTimerInterval = null;
      appData.activeQuiz = null;
      appData.studentSession = null;
      historyGuardPushed = false;
      persistState();
      const form = document.getElementById('student-register-form');
      if (form) form.reset();
      syncRegistrationAndBrandingUI();
      showView('view-student-register');
      showToast('Logged out cleanly. Your quiz history remains safely saved.', 'info');
    };

    if (appData.activeQuiz) {
      openConfirmModal(
        'Logout During Active Quiz?',
        'Logging out will end your current in-progress quiz attempt. Previously submitted results and daily activity remain safe.',
        'Logout',
        true,
        performLogout
      );
    } else {
      performLogout();
    }
  }

  // ==================== ADMIN PANEL & SECURITY ====================
  function renderAdminLoginMode() {
    const supaCfg = Supa ? Supa.resolveConfig(appData.settings) : { configured: false };
    const modeHeading = document.getElementById('admin-login-mode-title');
    const modeDesc = document.getElementById('admin-login-mode-desc');
    const emailInput = document.getElementById('admin-supa-email');
    const passInput = document.getElementById('admin-supa-password');

    if (emailInput) emailInput.value = '';
    if (passInput) passInput.value = '';
    if (modeHeading) modeHeading.textContent = 'Admin Panel Login';
    if (modeDesc) {
      modeDesc.textContent = supaCfg.configured
        ? 'Sign in with your Supabase allow-listed admin email and password.'
        : 'Configure Supabase URL & Anon Key in assets/js/novaquiz-config.js to sign in.';
    }
  }

  function openAdminArea() {
    if (isAdminLoggedIn) {
      showView('view-admin-dashboard');
      switchAdminTab(currentAdminTab);
      return;
    }
    const existingSupaSession = Supa ? Supa.loadAdminSession() : null;
    if (existingSupaSession) {
      isAdminLoggedIn = true;
      showView('view-admin-dashboard');
      switchAdminTab(currentAdminTab);
      syncCourseBanksAndPublishOnAdminLogin();
      syncAttemptsFromCloud(true);
      return;
    }
    renderAdminLoginMode();
    showView('view-admin-login');
  }

  function switchAdminTab(tabName) {
    currentAdminTab = tabName;
    ['overview', 'questions', 'results', 'settings'].forEach((t) => {
      const el = document.getElementById(`admin-tab-${t}`);
      if (el) el.classList.toggle('hidden', t !== tabName);
    });
    document.querySelectorAll('.admin-tab-btn').forEach((btn) => {
      const active = btn.getAttribute('data-admin-tab') === tabName;
      btn.className = active
        ? 'admin-tab-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold bg-indigo-600 text-white'
        : 'admin-tab-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100';
    });
    if (tabName === 'overview') renderAdminOverview();
    if (tabName === 'questions') {
      renderAdminCourseCards();
      renderAdminQuestions();
    }
    if (tabName === 'results') {
      renderAdminResults();
      syncAttemptsFromCloud(true);
    }
    if (tabName === 'settings') populateAdminSettings();
  }

  function renderAdminOverview() {
    const totalQ = appData.questions.length;
    const stats = Core.computeAdminAnalytics(appData.attempts);

    document.getElementById('stat-total-questions').textContent = String(totalQ);
    document.getElementById('stat-total-attempts').textContent = String(stats.totalAttempts);
    document.getElementById('stat-avg-score').textContent = `${stats.averageScorePercent}%`;
    document.getElementById('stat-pass-rate').textContent = `${stats.passRatePercent}%`;

    const topics = getTopics();
    const topicContainer = document.getElementById('overview-topic-bars');
    topicContainer.innerHTML = topics.length === 0
      ? '<p class="text-sm text-slate-500">Selected course bank is empty — import JSON questions in Questions Bank.</p>'
      : topics.map((t) => {
          const count = appData.questions.filter((q) => q.topic === t).length;
          const pct = totalQ > 0 ? Math.round((count / totalQ) * 100) : 0;
          return `<div><div class="flex justify-between text-xs font-semibold text-slate-700 mb-1"><span>${escapeHtml(t)}</span><span>${count} Qs</span></div><div class="w-full h-2 bg-slate-100 rounded-full overflow-hidden"><div class="h-full bg-indigo-500 rounded-full" style="width:${pct}%"></div></div></div>`;
        }).join('');

    const recent = appData.attempts.slice(0, 5);
    document.getElementById('overview-recent-list').innerHTML = recent.length === 0
      ? '<p class="text-sm text-slate-500 py-4 text-center">No student submissions recorded yet.</p>'
      : recent.map((a) => `
          <div class="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100">
            <div class="min-w-0">
              <div class="font-semibold text-sm text-slate-900 truncate">${escapeHtml(a.studentName)}</div>
              <div class="text-xs text-slate-500">${escapeHtml(a.phone)} • ${escapeHtml(a.course || 'IT Skills')} • ${escapeHtml(a.submittedAt)}</div>
            </div>
            <div class="text-right shrink-0">
              <div class="font-bold text-sm text-slate-900">${a.score}/${a.total} (${a.percentage}%)</div>
              <span class="text-[11px] font-bold ${a.passed ? 'text-emerald-600' : 'text-rose-600'}">${a.passed ? 'PASS' : 'FAIL'}</span>
            </div>
          </div>
        `).join('');
  }

  function renderAdminQuestions() {
    const badge = document.getElementById('daily-status-badge');
    if (badge) {
      if (appData.questions.length === 0) {
        badge.textContent = `Question Bank Empty (${Core.getLocalDateStr()}) — Upload a JSON file to populate this course`;
      } else {
        badge.textContent = appData.settings.autoResetNextDay
          ? `Active Date: ${appData.activeDate} (${appData.questions.length} Qs) • Auto-clears next day`
          : `Active Date: ${appData.activeDate} (${appData.questions.length} Qs) • Persistent Practice Mode`;
      }
    }

    const filterSelect = document.getElementById('q-filter-topic');
    const prevFilter = filterSelect.value || 'All';
    const topics = getTopics();
    filterSelect.innerHTML = '<option value="All">All Topics</option>' + topics.map((t) => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('');
    filterSelect.value = topics.includes(prevFilter) ? prevFilter : 'All';

    const search = document.getElementById('q-search-input').value.trim().toLowerCase();
    const topicVal = filterSelect.value;

    const filtered = appData.questions.filter((q) => {
      const matchTopic = topicVal === 'All' || q.topic === topicVal;
      const matchSearch = !search || q.prompt.toLowerCase().includes(search) || (q.topic && q.topic.toLowerCase().includes(search)) || q.choices.some((o) => o.toLowerCase().includes(search));
      return matchTopic && matchSearch;
    });

    const listEl = document.getElementById('admin-questions-list');
    if (filtered.length === 0) {
      listEl.innerHTML = '<div class="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">No questions match the selected course or filter. Use <strong>Import JSON (Replace)</strong> or <strong>Add Question</strong>.</div>';
      return;
    }

    const letters = ['A', 'B', 'C', 'D'];
    listEl.innerHTML = filtered.map((q, idx) => `
      <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
        <div class="flex flex-wrap items-start justify-between gap-3 mb-3">
          <div class="space-y-1 flex-1 min-w-[200px]">
            <span class="inline-block px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-xs font-semibold">${escapeHtml(q.topic || 'General')}</span>
            <h4 class="font-bold text-slate-900 text-sm sm:text-base">${idx + 1}. ${escapeHtml(q.prompt)}</h4>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button type="button" data-edit-q="${escapeHtml(q.id)}" class="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold">Edit</button>
            <button type="button" data-delete-q="${escapeHtml(q.id)}" class="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold">Delete</button>
          </div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs sm:text-sm">
          ${q.choices.map((opt, i) => `
            <div class="px-3 py-2 rounded-lg border ${i === q.correctIndex ? 'border-emerald-300 bg-emerald-50 text-emerald-900 font-semibold' : 'border-slate-100 bg-slate-50 text-slate-700'}">
              <span class="font-bold mr-1.5">${letters[i]}.</span>${escapeHtml(opt)}
              ${i === q.correctIndex ? '<span class="ml-1.5 text-emerald-600">✓</span>' : ''}
            </div>
          `).join('')}
        </div>
      </div>
    `).join('');
  }

  function getFilteredAdminResults() {
    const dateFilter = document.getElementById('r-filter-date') ? document.getElementById('r-filter-date').value : 'all';
    const customDate = document.getElementById('r-custom-date') ? document.getElementById('r-custom-date').value : '';
    const courseFilter = document.getElementById('r-filter-course') ? document.getElementById('r-filter-course').value : 'All';
    const statusFilter = document.getElementById('r-filter-status') ? document.getElementById('r-filter-status').value : 'All';
    const searchQuery = document.getElementById('r-search-input') ? document.getElementById('r-search-input').value : '';

    return Core.filterAdminAttempts(appData.attempts, {
      dateFilter,
      customDate,
      todayStr: Core.getLocalDateStr(),
      courseFilter,
      statusFilter,
      searchQuery,
    });
  }

  function updateCloudBanner() {
    const banner = document.getElementById('cloud-sync-banner');
    const text = document.getElementById('cloud-sync-banner-text');
    if (!banner || !text) return;
    const cfg = Supa ? Supa.resolveConfig(appData.settings) : { configured: false };
    const session = Supa ? Supa.loadAdminSession() : null;

    if (cfg.configured && session) {
      banner.className = 'rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 bg-emerald-50 border-emerald-200 text-emerald-900 text-xs sm:text-sm';
      text.innerHTML = `<strong>Supabase Secure Sync Connected:</strong> Signed in as ${escapeHtml(session.user.email || 'Admin')}. Results sync securely with RLS enabled.`;
    } else if (cfg.configured) {
      banner.className = 'rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 bg-indigo-50 border-indigo-200 text-indigo-900 text-xs sm:text-sm';
      text.innerHTML = '<strong>Supabase Configured:</strong> Sign in with your Supabase Admin account to fetch cross-device records. Local attempts continue saving automatically.';
    } else {
      banner.className = 'rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 bg-amber-50 border-amber-200 text-amber-900 text-xs sm:text-sm';
      text.innerHTML = '<strong>Local Offline Storage Active:</strong> Student records are stored locally in this browser. Configure Supabase URL &amp; Anon Key in Settings (see <code>SECURE_BACKEND_SETUP.md</code>) for multi-device sync.';
    }
  }

  function renderAdminResults() {
    updateCloudBanner();
    const dateFilterEl = document.getElementById('r-filter-date');
    const customDateEl = document.getElementById('r-custom-date');
    if (dateFilterEl && customDateEl) {
      customDateEl.classList.toggle('hidden', dateFilterEl.value !== 'custom');
    }

    const filtered = getFilteredAdminResults();
    const analytics = Core.computeAdminAnalytics(filtered);

    document.getElementById('admin-stat-active-students').textContent = String(analytics.activeStudents);
    document.getElementById('admin-stat-attempts').textContent = String(analytics.totalAttempts);
    document.getElementById('admin-stat-avg').textContent = `${analytics.averageScorePercent}%`;
    document.getElementById('admin-stat-pass-rate').textContent = `${analytics.passRatePercent}%`;

    const tbody = document.getElementById('admin-results-tbody');
    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" class="py-8 text-center text-sm text-slate-500">No student records match the selected date, course, or search filter.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered.map((a) => `
      <tr class="hover:bg-slate-50/80">
        <td class="py-3 px-4 font-semibold text-slate-900">${escapeHtml(a.studentName)}</td>
        <td class="py-3 px-4 text-slate-700 font-medium">${escapeHtml(a.phone)}</td>
        <td class="py-3 px-4 text-xs text-slate-600">${escapeHtml(a.course || 'IT Skills')}</td>
        <td class="py-3 px-4 font-bold text-slate-900">${a.score} / ${a.total} <span class="text-xs font-semibold text-indigo-600">(${a.percentage}%)</span></td>
        <td class="py-3 px-4"><span class="px-2.5 py-0.5 rounded-full text-xs font-bold ${a.passed ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}">${a.passed ? 'PASS' : 'FAIL'}</span></td>
        <td class="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">${escapeHtml(a.submittedAt)}</td>
        <td class="py-3 px-4 text-right whitespace-nowrap">
          <button type="button" data-view-sheet="${escapeHtml(a.id)}" class="px-2.5 py-1 rounded-lg border border-indigo-200 text-indigo-700 hover:bg-indigo-50 text-xs font-semibold mr-1">View Sheet</button>
          <button type="button" data-delete-result="${escapeHtml(a.id)}" class="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold">Delete</button>
        </td>
      </tr>
    `).join('');
  }

  async function syncAttemptsFromCloud(silent) {
    updateCloudBanner();
    if (!Supa) return;
    const res = await Supa.fetchAdminAttempts(appData.settings);
    if (!res.ok) {
      if (!silent) {
        const msg = res.reason === 'not_configured'
          ? 'Supabase URL and Publishable/Anon Key are not configured yet. Using local offline storage.'
          : 'Sign in with your Supabase Admin account to sync live cloud results.';
        showToast(msg, 'info');
      }
      return;
    }

    const byId = new Map();
    appData.attempts.forEach((a) => byId.set(a.id, a));
    res.rows.forEach((row, idx) => {
      const normalized = Core.normalizeAttempt({
        ...row,
        syncedToCloud: true,
      }, idx);
      if (normalized && !byId.has(normalized.id)) {
        byId.set(normalized.id, normalized);
      }
    });

    appData.attempts = Array.from(byId.values()).sort((a, b) => (Date.parse(b.submittedIso || '') || 0) - (Date.parse(a.submittedIso || '') || 0));
    persistState();
    renderAdminResults();
    renderAdminOverview();
    if (!silent) showToast(`Synced ${res.rows.length} records from Supabase.`, 'success');
  }

  function updateBanksCloudStatusBadge() {
    const statusEl = document.getElementById('admin-banks-cloud-status');
    if (!statusEl || !appData) return;
    const banks = appData.courseBanks || {};
    const summary = ['it', 'soft', 'tailoring']
      .map((cid) => `${Core.COURSE_LABELS[cid]}: ${(banks[cid] || []).length} Qs`)
      .join(' • ');
    const cfg = Supa ? Supa.resolveConfig(appData.settings) : { configured: false };
    const session = Supa ? Supa.loadAdminSession() : null;
    if (cfg.configured && session) {
      statusEl.textContent = `${summary} — Live Supabase Cloud connected (auto-syncs on import).`;
    } else {
      statusEl.textContent = `${summary} — Sign in with Supabase Admin to publish banks across devices.`;
    }
  }

  function renderAdminCourseCards() {
    updateBanksCloudStatusBadge();
    const container = document.getElementById('admin-course-cards');
    if (!container || !appData) return;
    const banks = appData.courseBanks || {};
    container.innerHTML = ['it', 'soft', 'tailoring'].map((cid) => {
      const list = Array.isArray(banks[cid]) ? banks[cid] : [];
      const isSelected = appData.selectedCourse === cid;
      const isCloudSynced = Boolean(cloudBankSyncMap[cid]);
      const pillCls = list.length === 0
        ? 'bg-slate-100 text-slate-600'
        : (isCloudSynced ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800');
      const pillLabel = list.length === 0 ? 'Empty' : (isCloudSynced ? 'Cloud Live' : 'Local Only');
      return `
        <div class="rounded-2xl border p-4 bg-white shadow-xs transition-all ${isSelected ? 'border-indigo-500 ring-2 ring-indigo-100' : 'border-slate-200'}">
          <div class="flex items-start justify-between gap-2 mb-2">
            <div>
              <div class="text-sm font-extrabold text-slate-900">${escapeHtml(Core.COURSE_LABELS[cid] || cid)}</div>
              <div class="text-xs font-semibold text-indigo-600 mt-0.5">${list.length} Questions</div>
            </div>
            <span class="px-2 py-0.5 rounded-full text-[11px] font-bold ${pillCls}">${pillLabel}</span>
          </div>
          <div class="flex flex-wrap items-center gap-2 pt-1">
            <button type="button" data-select-course="${cid}" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold border ${isSelected ? 'bg-indigo-600 text-white border-indigo-600' : 'border-slate-300 text-slate-700 hover:bg-slate-50'}">
              ${isSelected ? 'Viewing' : 'Open Bank'}
            </button>
            <label class="inline-flex items-center px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer">
              <span>Import JSON</span>
              <input type="file" accept=".json" data-course-import="${cid}" class="hidden" />
            </label>
          </div>
        </div>
      `;
    }).join('');
  }

  async function syncCourseBanksFromCloud() {
    if (!Supa || !appData) {
      isInitialCloudSyncPending = false;
      syncRegistrationAndBrandingUI();
      return { ok: false };
    }
    try {
      const res = await Supa.fetchCloudBanksAndSettings(appData.settings);
      isInitialCloudSyncPending = false;
      if (!res || !res.ok) {
        syncRegistrationAndBrandingUI();
        renderAdminCourseCards();
        return res || { ok: false };
      }
      ['it', 'soft', 'tailoring'].forEach((cid) => {
        cloudBankSyncMap[cid] = Boolean(res.banksByCourse && res.banksByCourse[cid]);
      });
      const merged = Core.applyCloudSyncPayload(appData, res);
      if (merged.changed) {
        appData = merged.state;
        persistState();
      }
      syncRegistrationAndBrandingUI();
      renderAdminCourseCards();
      if (currentView === 'view-admin-dashboard') {
        renderAdminOverview();
        renderAdminQuestions();
        populateAdminSettings();
      }
      return res;
    } catch {
      isInitialCloudSyncPending = false;
      syncRegistrationAndBrandingUI();
      return { ok: false };
    }
  }

  async function publishCourseBankToCloud(courseId, silent) {
    if (!Supa || !appData) return { synced: false, reason: 'not_configured' };
    const safeCourse = Core.normalizeCourseId(courseId);
    const list = safeCourse === appData.selectedCourse
      ? appData.questions
      : (appData.courseBanks[safeCourse] || []);
    appData.courseBanks[safeCourse] = list;

    const res = await Supa.upsertCourseBank(safeCourse, list, appData.activeDate, appData.settings);
    if (res.synced) {
      appData.bankUpdatedAt = appData.bankUpdatedAt || { it: '', soft: '', tailoring: '' };
      appData.bankUpdatedAt[safeCourse] = res.updatedAt || new Date().toISOString();
      cloudBankSyncMap[safeCourse] = true;
      persistState();
      renderAdminCourseCards();
    } else if (res.reason === 'session_expired' && !silent) {
      cloudBankSyncMap[safeCourse] = false;
      renderAdminCourseCards();
      showToast('Admin session expired — please logout and sign in again to sync cloud changes.', 'error');
    } else if (!silent && res.reason !== 'not_configured' && res.reason !== 'not_authenticated') {
      showToast('Saved locally, but Supabase cloud sync failed. Check Supabase table/permissions.', 'warning');
    }
    return res;
  }

  async function syncAllCourseBanksToCloud(silent) {
    if (!Supa || !appData) return { ok: false };
    appData.courseBanks[appData.selectedCourse] = appData.questions;
    const results = await Promise.all([
      ...['it', 'soft', 'tailoring'].map((cid) => publishCourseBankToCloud(cid, true)),
      Supa.upsertPortalSettings(appData.settings, appData.settings),
    ]);
    const expired = results.some((r) => r && r.reason === 'session_expired');
    const allSynced = results.every((r) => r && r.synced);
    renderAdminCourseCards();
    if (!silent) {
      if (allSynced) {
        showToast('All 3 course banks & settings synced live to Supabase for all students!', 'success');
      } else if (expired) {
        showToast('Admin session expired — please logout and sign in again to sync to Supabase.', 'error');
      } else {
        showToast('Could not sync all course banks to Supabase. Check SQL schema & connection.', 'error');
      }
    }
    return { ok: allSynced };
  }

  async function syncCourseBanksAndPublishOnAdminLogin() {
    if (!Supa || !appData) return;
    const res = await Supa.fetchCloudBanksAndSettings(appData.settings);
    if (!res || !res.ok) {
      showToast('Could not connect to Supabase course_banks table. Check SQL migration or connection.', 'warning');
      return;
    }

    const remoteBanks = res.banksByCourse || {};
    let autoPublishedCount = 0;
    let publishErrorMsg = '';

    for (const cid of ['it', 'soft', 'tailoring']) {
      const localList = cid === appData.selectedCourse
        ? appData.questions
        : (appData.courseBanks[cid] || []);
      const remote = remoteBanks[cid];
      const remoteLen = remote && Array.isArray(remote.questions) ? remote.questions.length : 0;
      const localTs = Date.parse((appData.bankUpdatedAt && appData.bankUpdatedAt[cid]) || '') || 0;
      const remoteTs = Date.parse((remote && remote.updatedAt) || '') || 0;

      const itChanged = cid === 'it' && JSON.stringify(localList) !== JSON.stringify(DEFAULT_IT_QUESTIONS);
      const shouldPushLocal =
        (!remote && localList.length > 0 && (cid !== 'it' || localTs > 0 || itChanged)) ||
        (remote && remoteLen === 0 && cid !== 'it' && localList.length > 0 && !remoteTs) ||
        (localTs > 0 && localTs > remoteTs);

      if (shouldPushLocal) {
        const pushRes = await publishCourseBankToCloud(cid, true);
        if (pushRes.synced) {
          autoPublishedCount += 1;
        } else if (!publishErrorMsg) {
          publishErrorMsg = pushRes.message || pushRes.reason || 'Cloud sync failed';
        }
      } else if (remote) {
        cloudBankSyncMap[cid] = true;
      }
    }

    if (!res.portalSettings || (appData.settingsUpdatedAt && Date.parse(appData.settingsUpdatedAt) > (Date.parse(res.portalSettings.updatedAt || '') || 0))) {
      await Supa.upsertPortalSettings(appData.settings, appData.settings);
    }

    const refreshed = await Supa.fetchCloudBanksAndSettings(appData.settings);
    if (refreshed && refreshed.ok) {
      ['it', 'soft', 'tailoring'].forEach((cid) => {
        cloudBankSyncMap[cid] = Boolean(refreshed.banksByCourse && refreshed.banksByCourse[cid]);
      });
      const merged = Core.applyCloudSyncPayload(appData, refreshed);
      if (merged.changed) {
        appData = merged.state;
        persistState();
      }
    }

    syncRegistrationAndBrandingUI();
    renderAdminCourseCards();
    if (currentView === 'view-admin-dashboard') {
      renderAdminOverview();
      renderAdminQuestions();
      populateAdminSettings();
    }
    if (publishErrorMsg) {
      showToast(`Cloud publish issue: ${publishErrorMsg}`, 'warning');
    } else if (autoPublishedCount > 0) {
      showToast(`Published ${autoPublishedCount} local uploaded course bank${autoPublishedCount > 1 ? 's' : ''} live to Supabase!`, 'success');
    }
  }

  async function handleCourseQuestionsImport(targetCourseId, file, inputEl) {
    if (!file) return;
    const safeCourse = Core.normalizeCourseId(targetCourseId);
    const reader = new FileReader();
    reader.onload = async () => {
      const parsed = Core.validateAndParseQuestionsImport(String(reader.result || ''));
      if (!parsed.ok || parsed.validCount === 0) {
        showToast(parsed.errors[0] || 'Invalid JSON question schema.', 'error');
      } else {
        if (appData.selectedCourse !== safeCourse) {
          selectCourse(safeCourse);
        }
        appData.questions = parsed.questions;
        appData.courseBanks[safeCourse] = parsed.questions;
        appData.activeDate = Core.getLocalDateStr();
        appData.bankUpdatedAt = appData.bankUpdatedAt || { it: '', soft: '', tailoring: '' };
        appData.bankUpdatedAt[safeCourse] = new Date().toISOString();
        appData.settings.questionsPerQuiz = 0; // Dynamic: reflect uploaded bank count automatically
        appData.settingsUpdatedAt = new Date().toISOString();
        persistState();
        renderAdminCourseCards();
        renderAdminQuestions();
        syncRegistrationAndBrandingUI();

        const [bankSyncRes] = await Promise.all([
          publishCourseBankToCloud(safeCourse, true),
          Supa ? Supa.upsertPortalSettings(appData.settings, appData.settings) : Promise.resolve({ synced: false }),
        ]);

        const warn = parsed.invalidCount > 0 ? ` (${parsed.invalidCount} invalid skipped)` : '';
        const courseLabel = Core.COURSE_LABELS[safeCourse] || safeCourse;
        if (bankSyncRes.synced) {
          showToast(`Replaced ${courseLabel} with ${parsed.validCount} valid questions & synced live${warn}.`, 'success');
        } else if (bankSyncRes.reason === 'session_expired' || bankSyncRes.reason === 'not_authenticated') {
          showToast(`Replaced ${courseLabel} locally (${parsed.validCount} Qs), but Admin session expired — re-login & click Sync All.`, 'warning');
        } else if (bankSyncRes.reason === 'http_error' || bankSyncRes.reason === 'network_error') {
          showToast(`Saved ${courseLabel} locally (${parsed.validCount} Qs), but Supabase sync failed (${bankSyncRes.status || bankSyncRes.reason}).`, 'warning');
        } else {
          showToast(`Replaced ${courseLabel} with ${parsed.validCount} valid questions${warn}.`, 'success');
        }
      }
      if (inputEl) inputEl.value = '';
    };
    reader.readAsText(file);
  }

  function populateAdminSettings() {
    const s = appData.settings;
    document.getElementById('set-center-name').value = s.centerName;
    document.getElementById('set-center-subtitle').value = s.subtitle;
    document.getElementById('set-timer').value = s.timerMinutes;
    document.getElementById('set-pass').value = s.passPercent;
    document.getElementById('set-q-limit').value = s.questionsPerQuiz;
    document.getElementById('set-shuffle').checked = Boolean(s.shuffleQuestions);
    document.getElementById('set-auto-reset').checked = Boolean(s.autoResetNextDay);
    document.getElementById('set-supabase-url').value = s.supabaseUrl || '';
    document.getElementById('set-supabase-anon-key').value = s.supabaseAnonKey || '';
  }

  function openQuestionModal(q) {
    const isEdit = Boolean(q);
    document.getElementById('q-modal-title').textContent = isEdit ? 'Edit Question' : 'Add New Question';
    document.getElementById('q-form-id').value = isEdit ? q.id : '';
    document.getElementById('q-form-topic').value = isEdit ? q.topic : 'Computer Fundamentals';
    document.getElementById('q-form-text').value = isEdit ? q.prompt : '';
    document.getElementById('q-form-opt0').value = isEdit ? q.choices[0] : '';
    document.getElementById('q-form-opt1').value = isEdit ? q.choices[1] : '';
    document.getElementById('q-form-opt2').value = isEdit ? q.choices[2] : '';
    document.getElementById('q-form-opt3').value = isEdit ? q.choices[3] : '';
    document.getElementById('q-form-correct').value = isEdit ? String(q.correctIndex) : '0';
    document.getElementById('question-modal').classList.remove('hidden');
  }

  function closeQuestionModal() {
    document.getElementById('question-modal').classList.add('hidden');
  }

  function downloadFile(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function exportResultsCsv() {
    const filtered = getFilteredAdminResults();
    if (filtered.length === 0) {
      showToast('No results available to export for the current filter.', 'info');
      return;
    }
    const dateFilter = document.getElementById('r-filter-date') ? document.getElementById('r-filter-date').value : 'all';
    const customDate = document.getElementById('r-custom-date') ? document.getElementById('r-custom-date').value : '';
    const dateTag = dateFilter === 'custom' && customDate ? customDate : Core.getLocalDateStr();
    const csv = Core.buildResultsCsv(filtered);
    downloadFile(csv, `novaquiz_student_results_${dateTag}.csv`, 'text/csv;charset=utf-8;');
    showToast(`Exported ${filtered.length} records to novaquiz_student_results_${dateTag}.csv`, 'success');
  }

  // ==================== EVENT BINDING ====================
  function bindEvents() {
    // Interruption / Auto-Save Resilience Listeners
    document.addEventListener('visibilitychange', () => {
      if (!appData.activeQuiz) return;
      if (document.visibilityState === 'hidden') {
        hiddenAtTs = Date.now();
        appData.activeQuiz.lastSavedTimestamp = Date.now();
        persistState();
      } else if (document.visibilityState === 'visible') {
        updateTimerDisplay();
        if (hiddenAtTs && Date.now() - hiddenAtTs > 3000) {
          showToast('Welcome back! Your quiz progress & timer were preserved.', 'info');
        }
        hiddenAtTs = null;
      }
    });

    window.addEventListener('pagehide', () => {
      if (appData.activeQuiz) {
        appData.activeQuiz.lastSavedTimestamp = Date.now();
        persistState();
      }
    });

    window.addEventListener('beforeunload', (e) => {
      if (appData.activeQuiz && currentView === 'view-student-quiz') {
        appData.activeQuiz.lastSavedTimestamp = Date.now();
        persistState();
        e.preventDefault();
        e.returnValue = '';
      }
    });

    window.addEventListener('popstate', () => {
      if (appData.activeQuiz && currentView === 'view-student-quiz') {
        appData.activeQuiz.lastSavedTimestamp = Date.now();
        persistState();
        historyGuardPushed = false;
        pushQuizHistoryGuard();
        const backAlert = document.getElementById('quiz-back-guard-alert');
        if (backAlert) backAlert.classList.remove('hidden');
        showToast('Quiz in progress — Back navigation blocked and progress auto-saved.', 'warning');
      }
    });

    window.addEventListener('afterprint', () => {
      document.title = originalDocTitle;
    });

    // Header Navigation
    document.getElementById('nav-brand-btn').addEventListener('click', () => {
      if (appData.activeQuiz && currentView === 'view-student-quiz') {
        openConfirmModal('Pause Active Quiz?', 'Your answers and timer are auto-saved. Pause and return to Home?', 'Save & Pause', false, pauseActiveQuizToHome);
      } else {
        syncRegistrationAndBrandingUI();
        showView('view-student-register');
      }
    });

    document.getElementById('nav-student-btn').addEventListener('click', () => {
      if (appData.activeQuiz) {
        resumeSavedQuiz();
      } else {
        syncRegistrationAndBrandingUI();
        showView('view-student-register');
      }
    });

    document.getElementById('nav-activity-btn').addEventListener('click', () => {
      if (appData.activeQuiz && currentView === 'view-student-quiz') {
        openConfirmModal('Pause Quiz to View Activity?', 'Your current quiz progress is auto-saved so you can resume anytime.', 'Save & View Activity', false, () => {
          clearInterval(quizTimerInterval);
          quizTimerInterval = null;
          persistState();
          renderStudentActivityDashboard();
          showView('view-student-activity');
        });
        return;
      }
      renderStudentActivityDashboard();
      showView('view-student-activity');
    });

    document.getElementById('nav-admin-btn').addEventListener('click', () => {
      if (appData.activeQuiz && currentView === 'view-student-quiz') {
        openConfirmModal('Pause Quiz to Open Admin?', 'Your active quiz progress is auto-saved. Continue to Admin Panel?', 'Save & Open Admin', false, () => {
          clearInterval(quizTimerInterval);
          quizTimerInterval = null;
          persistState();
          openAdminArea();
        });
        return;
      }
      openAdminArea();
    });

    const guideLink = document.getElementById('nav-study-guide-link');
    if (guideLink) {
      guideLink.addEventListener('click', (e) => {
        if (appData.activeQuiz && currentView === 'view-student-quiz') {
          e.preventDefault();
          openConfirmModal('Leave Active Quiz?', 'Your quiz progress is saved. Leave to open the Study Guide?', 'Open Study Guide', false, () => {
            clearInterval(quizTimerInterval);
            quizTimerInterval = null;
            persistState();
            window.location.href = guideLink.href;
          });
        }
      });
    }

    document.getElementById('header-student-logout-btn').addEventListener('click', logoutStudentSession);
    const mobileLogoutBtn = document.getElementById('mobile-student-logout-btn');
    if (mobileLogoutBtn) mobileLogoutBtn.addEventListener('click', logoutStudentSession);
    const signedinLogoutBtn = document.getElementById('signedin-logout-btn');
    if (signedinLogoutBtn) signedinLogoutBtn.addEventListener('click', logoutStudentSession);

    const signedinActivityBtn = document.getElementById('signedin-activity-btn');
    if (signedinActivityBtn) {
      signedinActivityBtn.addEventListener('click', () => {
        renderStudentActivityDashboard();
        showView('view-student-activity');
      });
    }

    // Course selector sync
    document.getElementById('reg-course').addEventListener('change', (e) => selectCourse(e.target.value));
    document.getElementById('admin-course-selector').addEventListener('change', (e) => selectCourse(e.target.value));

    // Registration / Start Quiz Form
    document.getElementById('student-register-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (isInitialCloudSyncPending && initialCloudSyncPromise) {
        await initialCloudSyncPromise;
      }
      if (appData.studentSession && appData.studentSession.name && appData.studentSession.phone) {
        startQuiz(appData.studentSession);
        return;
      }
      const name = document.getElementById('reg-name').value.trim();
      const phone = Core.normalizePhone(document.getElementById('reg-phone').value);
      if (!name) {
        showToast('Please enter your full name.', 'error');
        return;
      }
      if (!phone) {
        showToast('Please enter a valid 10-digit mobile number.', 'error');
        return;
      }
      startQuiz({ name, phone });
    });

    // Activity Guest Sign-in Form
    const actSignInForm = document.getElementById('activity-signin-form');
    if (actSignInForm) {
      actSignInForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = document.getElementById('act-signin-name').value.trim();
        const phone = Core.normalizePhone(document.getElementById('act-signin-phone').value);
        if (!name || !phone) {
          showToast('Enter your name and 10-digit mobile number to view activity.', 'error');
          return;
        }
        appData.studentSession = { name, phone, loggedInAt: new Date().toISOString() };
        persistState();
        syncRegistrationAndBrandingUI();
        renderStudentActivityDashboard();
        showToast('Signed in! Showing your daily activity dashboard.', 'success');
      });
    }

    // Resume / Discard Unfinished Quiz Buttons
    const resumeBtn = document.getElementById('btn-resume-quiz');
    if (resumeBtn) resumeBtn.addEventListener('click', resumeSavedQuiz);
    const discardBtn = document.getElementById('btn-discard-quiz');
    if (discardBtn) {
      discardBtn.addEventListener('click', () => {
        openConfirmModal('Discard Saved Quiz?', 'Your unfinished answers and timer will be cleared.', 'Discard', true, () => {
          appData.activeQuiz = null;
          persistState();
          renderResumeQuizCard();
          showToast('Saved unfinished quiz cleared.', 'info');
        });
      });
    }

    // Back-guard inline alert actions
    const backDismissBtn = document.getElementById('quiz-back-dismiss-btn');
    if (backDismissBtn) {
      backDismissBtn.addEventListener('click', () => {
        document.getElementById('quiz-back-guard-alert').classList.add('hidden');
      });
    }
    const backPauseBtn = document.getElementById('quiz-back-pause-btn');
    if (backPauseBtn) backPauseBtn.addEventListener('click', pauseActiveQuizToHome);

    // Pause button in active quiz header
    const pauseQuizBtn = document.getElementById('quiz-pause-btn');
    if (pauseQuizBtn) pauseQuizBtn.addEventListener('click', pauseActiveQuizToHome);

    // Active Quiz Question Controls
    document.getElementById('quiz-options-container').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-option-idx]');
      if (!btn || !appData.activeQuiz) return;
      appData.activeQuiz.answers[appData.activeQuiz.currentIndex] = Number(btn.getAttribute('data-option-idx'));
      appData.activeQuiz.lastSavedTimestamp = Date.now();
      persistState();
      renderQuizQuestion();
    });

    document.getElementById('quiz-palette-grid').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-palette-idx]');
      if (!btn || !appData.activeQuiz) return;
      appData.activeQuiz.currentIndex = Number(btn.getAttribute('data-palette-idx'));
      appData.activeQuiz.lastSavedTimestamp = Date.now();
      persistState();
      renderQuizQuestion();
    });

    document.getElementById('quiz-prev-btn').addEventListener('click', () => {
      if (appData.activeQuiz && appData.activeQuiz.currentIndex > 0) {
        appData.activeQuiz.currentIndex -= 1;
        appData.activeQuiz.lastSavedTimestamp = Date.now();
        persistState();
        renderQuizQuestion();
      }
    });

    document.getElementById('quiz-clear-opt-btn').addEventListener('click', () => {
      if (appData.activeQuiz) {
        appData.activeQuiz.answers[appData.activeQuiz.currentIndex] = null;
        appData.activeQuiz.lastSavedTimestamp = Date.now();
        persistState();
        renderQuizQuestion();
      }
    });

    const markBtn = document.getElementById('quiz-mark-review-btn');
    if (markBtn) {
      markBtn.addEventListener('click', () => {
        if (!appData.activeQuiz) return;
        const idx = appData.activeQuiz.currentIndex;
        appData.activeQuiz.markedForReview[idx] = !appData.activeQuiz.markedForReview[idx];
        appData.activeQuiz.lastSavedTimestamp = Date.now();
        persistState();
        renderQuizQuestion();
      });
    }

    document.getElementById('quiz-next-btn').addEventListener('click', () => {
      if (!appData.activeQuiz) return;
      if (appData.activeQuiz.currentIndex < appData.activeQuiz.questions.length - 1) {
        appData.activeQuiz.currentIndex += 1;
        appData.activeQuiz.lastSavedTimestamp = Date.now();
        persistState();
        renderQuizQuestion();
      } else {
        promptSubmitQuiz();
      }
    });

    document.getElementById('quiz-submit-top-btn').addEventListener('click', promptSubmitQuiz);

    // Keyboard shortcuts in active quiz & Escape for modals
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeConfirmModal();
        closeQuestionModal();
        document.getElementById('sheet-modal').classList.add('hidden');
        document.getElementById('certificate-modal').classList.add('hidden');
        return;
      }
      if (currentView !== 'view-student-quiz' || !appData.activeQuiz) return;
      const tag = document.activeElement ? document.activeElement.tagName : '';
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;
      const anyModalOpen = ['confirm-modal', 'question-modal', 'sheet-modal', 'certificate-modal']
        .some((id) => !document.getElementById(id).classList.contains('hidden'));
      if (anyModalOpen) return;

      if (e.key === 'ArrowRight') {
        if (appData.activeQuiz.currentIndex < appData.activeQuiz.questions.length - 1) {
          appData.activeQuiz.currentIndex += 1;
          appData.activeQuiz.lastSavedTimestamp = Date.now();
          persistState();
          renderQuizQuestion();
        }
      } else if (e.key === 'ArrowLeft') {
        if (appData.activeQuiz.currentIndex > 0) {
          appData.activeQuiz.currentIndex -= 1;
          appData.activeQuiz.lastSavedTimestamp = Date.now();
          persistState();
          renderQuizQuestion();
        }
      } else if (['1', '2', '3', '4'].includes(e.key)) {
        appData.activeQuiz.answers[appData.activeQuiz.currentIndex] = Number(e.key) - 1;
        appData.activeQuiz.lastSavedTimestamp = Date.now();
        persistState();
        renderQuizQuestion();
      } else if (e.key.toLowerCase() === 'm') {
        const idx = appData.activeQuiz.currentIndex;
        appData.activeQuiz.markedForReview[idx] = !appData.activeQuiz.markedForReview[idx];
        appData.activeQuiz.lastSavedTimestamp = Date.now();
        persistState();
        renderQuizQuestion();
      }
    });

    // Result View Controls
    document.querySelectorAll('[data-review-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        resultReviewFilter = btn.getAttribute('data-review-filter') || 'all';
        updateResultReviewList();
      });
    });

    document.getElementById('res-new-quiz-btn').addEventListener('click', () => {
      syncRegistrationAndBrandingUI();
      showView('view-student-register');
    });

    const resActBtn = document.getElementById('res-activity-btn');
    if (resActBtn) {
      resActBtn.addEventListener('click', () => {
        renderStudentActivityDashboard();
        showView('view-student-activity');
      });
    }

    document.getElementById('res-certificate-btn').addEventListener('click', () => {
      openCertificateModal(lastResultAttempt);
    });

    document.getElementById('cert-close-btn').addEventListener('click', () => {
      document.getElementById('certificate-modal').classList.add('hidden');
    });

    document.getElementById('cert-print-btn').addEventListener('click', () => {
      if (lastResultAttempt) {
        originalDocTitle = document.title;
        document.title = `novaquiz_certificate_${lastResultAttempt.id}`;
      }
      window.print();
      setTimeout(() => { document.title = originalDocTitle; }, 1000);
    });

    // Activity History Actions (Review / Certificate / Quick Start)
    const actHistoryEl = document.getElementById('act-history-list');
    if (actHistoryEl) {
      actHistoryEl.addEventListener('click', (e) => {
        const reviewBtn = e.target.closest('[data-act-review]');
        if (reviewBtn) {
          const att = appData.attempts.find((a) => a.id === reviewBtn.getAttribute('data-act-review'));
          if (att) openAnswerSheetModal(att);
          return;
        }
        const certBtn = e.target.closest('[data-act-cert]');
        if (certBtn) {
          const att = appData.attempts.find((a) => a.id === certBtn.getAttribute('data-act-cert'));
          if (att) openCertificateModal(att);
        }
      });
    }

    const actStartQuizBtn = document.getElementById('act-start-quiz-btn');
    if (actStartQuizBtn) {
      actStartQuizBtn.addEventListener('click', () => {
        syncRegistrationAndBrandingUI();
        showView('view-student-register');
      });
    }

    // Admin Login Handler (Supabase Auth)
    const supaLoginForm = document.getElementById('admin-supabase-login-form');
    if (supaLoginForm) {
      supaLoginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('admin-supa-email').value.trim();
        const password = document.getElementById('admin-supa-password').value;
        try {
          await Supa.adminSignIn(email, password, appData.settings);
          isAdminLoggedIn = true;
          showToast('Signed in with Supabase Auth!', 'success');
          showView('view-admin-dashboard');
          switchAdminTab('overview');
          syncCourseBanksAndPublishOnAdminLogin();
          syncAttemptsFromCloud(true);
        } catch (err) {
          showToast(err && err.message ? err.message : 'Supabase sign-in failed.', 'error');
        }
      });
    }

    document.getElementById('admin-logout-btn').addEventListener('click', async () => {
      isAdminLoggedIn = false;
      if (Supa) await Supa.adminSignOut(appData.settings);
      syncRegistrationAndBrandingUI();
      showView('view-student-register');
      showToast('Admin signed out.', 'info');
    });

    document.querySelectorAll('.admin-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchAdminTab(btn.getAttribute('data-admin-tab')));
    });

    const syncBanksBtn = document.getElementById('btn-sync-banks-cloud');
    if (syncBanksBtn) {
      syncBanksBtn.addEventListener('click', () => syncAllCourseBanksToCloud(false));
    }

    const courseCardsEl = document.getElementById('admin-course-cards');
    if (courseCardsEl) {
      courseCardsEl.addEventListener('click', (e) => {
        const selectBtn = e.target.closest('[data-select-course]');
        if (selectBtn) {
          selectCourse(selectBtn.getAttribute('data-select-course'));
        }
      });
      courseCardsEl.addEventListener('change', (e) => {
        const fileInput = e.target.closest('input[data-course-import]');
        if (!fileInput) return;
        const cid = fileInput.getAttribute('data-course-import');
        const file = fileInput.files && fileInput.files[0];
        handleCourseQuestionsImport(cid, file, fileInput);
      });
    }

    // Questions CRUD & Import/Export
    document.getElementById('q-search-input').addEventListener('input', renderAdminQuestions);
    document.getElementById('q-filter-topic').addEventListener('change', renderAdminQuestions);
    document.getElementById('btn-add-question').addEventListener('click', () => openQuestionModal(null));
    document.getElementById('q-modal-close').addEventListener('click', closeQuestionModal);
    document.getElementById('q-modal-cancel').addEventListener('click', closeQuestionModal);

    document.getElementById('question-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const id = document.getElementById('q-form-id').value;
      const payload = {
        id: id || `q_${Date.now()}`,
        topic: document.getElementById('q-form-topic').value.trim() || 'General',
        prompt: document.getElementById('q-form-text').value.trim(),
        choices: [
          document.getElementById('q-form-opt0').value.trim(),
          document.getElementById('q-form-opt1').value.trim(),
          document.getElementById('q-form-opt2').value.trim(),
          document.getElementById('q-form-opt3').value.trim(),
        ],
        correctIndex: Number(document.getElementById('q-form-correct').value),
      };
      if (id) {
        const idx = appData.questions.findIndex((q) => q.id === id);
        if (idx !== -1) appData.questions[idx] = payload;
        showToast('Question updated.', 'success');
      } else {
        appData.questions.unshift(payload);
        appData.activeDate = Core.getLocalDateStr();
        showToast('New question added.', 'success');
      }
      appData.bankUpdatedAt = appData.bankUpdatedAt || { it: '', soft: '', tailoring: '' };
      appData.bankUpdatedAt[appData.selectedCourse] = new Date().toISOString();
      persistState();
      closeQuestionModal();
      renderAdminCourseCards();
      renderAdminQuestions();
      syncRegistrationAndBrandingUI();
      publishCourseBankToCloud(appData.selectedCourse, true);
    });

    document.getElementById('admin-questions-list').addEventListener('click', (e) => {
      const editBtn = e.target.closest('[data-edit-q]');
      if (editBtn) {
        const q = appData.questions.find((item) => item.id === editBtn.getAttribute('data-edit-q'));
        if (q) openQuestionModal(q);
        return;
      }
      const delBtn = e.target.closest('[data-delete-q]');
      if (delBtn) {
        const qId = delBtn.getAttribute('data-delete-q');
        openConfirmModal('Delete Question?', 'Remove this question from the selected course bank?', 'Delete', true, () => {
          appData.questions = appData.questions.filter((item) => item.id !== qId);
          appData.bankUpdatedAt = appData.bankUpdatedAt || { it: '', soft: '', tailoring: '' };
          appData.bankUpdatedAt[appData.selectedCourse] = new Date().toISOString();
          persistState();
          renderAdminCourseCards();
          renderAdminQuestions();
          syncRegistrationAndBrandingUI();
          publishCourseBankToCloud(appData.selectedCourse, true);
          showToast('Question deleted.', 'info');
        });
      }
    });

    document.getElementById('btn-export-questions').addEventListener('click', () => {
      const fname = `novaquiz_${appData.selectedCourse}_questions.json`;
      downloadFile(JSON.stringify(appData.questions, null, 2), fname, 'application/json');
      showToast(`Exported ${appData.questions.length} questions to ${fname}`, 'success');
    });

    document.getElementById('btn-clear-questions').addEventListener('click', () => {
      openConfirmModal('Clear Selected Course Bank?', 'All questions in this course bank will be removed. Student results and activity remain safe.', 'Clear All', true, () => {
        appData.questions = [];
        appData.bankUpdatedAt = appData.bankUpdatedAt || { it: '', soft: '', tailoring: '' };
        appData.bankUpdatedAt[appData.selectedCourse] = new Date().toISOString();
        persistState();
        renderAdminCourseCards();
        renderAdminQuestions();
        syncRegistrationAndBrandingUI();
        publishCourseBankToCloud(appData.selectedCourse, true);
        showToast('Course questions cleared.', 'info');
      });
    });

    document.getElementById('input-import-questions').addEventListener('change', (e) => {
      const file = e.target.files[0];
      handleCourseQuestionsImport(appData.selectedCourse, file, e.target);
    });

    // Admin Results & Analytics Filters
    ['r-search-input', 'r-filter-status', 'r-filter-date', 'r-filter-course', 'r-custom-date'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener(id === 'r-search-input' ? 'input' : 'change', renderAdminResults);
      }
    });

    document.getElementById('btn-sync-cloud').addEventListener('click', () => syncAttemptsFromCloud(false));
    document.getElementById('btn-export-csv').addEventListener('click', exportResultsCsv);

    document.getElementById('btn-clear-results').addEventListener('click', () => {
      if (appData.attempts.length === 0) {
        showToast('No results to clear.', 'info');
        return;
      }
      openConfirmModal('Clear All Local Results?', 'All locally stored student results will be deleted.', 'Clear All', true, () => {
        appData.attempts = [];
        persistState();
        renderAdminResults();
        renderAdminOverview();
        showToast('Local student results cleared.', 'info');
      });
    });

    document.getElementById('admin-results-tbody').addEventListener('click', (e) => {
      const viewBtn = e.target.closest('[data-view-sheet]');
      if (viewBtn) {
        const att = appData.attempts.find((a) => a.id === viewBtn.getAttribute('data-view-sheet'));
        if (att) openAnswerSheetModal(att);
        return;
      }
      const delBtn = e.target.closest('[data-delete-result]');
      if (delBtn) {
        const id = delBtn.getAttribute('data-delete-result');
        openConfirmModal('Delete Result?', 'Delete this student attempt record?', 'Delete', true, async () => {
          appData.attempts = appData.attempts.filter((a) => a.id !== id);
          persistState();
          renderAdminResults();
          renderAdminOverview();
          if (Supa) await Supa.deleteAdminAttempt(id, appData.settings);
          showToast('Attempt deleted.', 'info');
        });
      }
    });

    document.getElementById('sheet-modal-close').addEventListener('click', () => {
      document.getElementById('sheet-modal').classList.add('hidden');
    });

    // Admin Settings Form
    document.getElementById('admin-settings-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const qLimitRaw = document.getElementById('set-q-limit').value;
      appData.settings = Core.sanitizeSettings({
        ...appData.settings,
        centerName: document.getElementById('set-center-name').value.trim(),
        subtitle: document.getElementById('set-center-subtitle').value.trim(),
        timerMinutes: Number(document.getElementById('set-timer').value),
        passPercent: Number(document.getElementById('set-pass').value),
        questionsPerQuiz: qLimitRaw === '' ? 0 : Number(qLimitRaw),
        shuffleQuestions: document.getElementById('set-shuffle').checked,
        autoResetNextDay: document.getElementById('set-auto-reset').checked,
        supabaseUrl: document.getElementById('set-supabase-url').value.trim(),
        supabaseAnonKey: document.getElementById('set-supabase-anon-key').value.trim(),
      });
      appData.settingsUpdatedAt = new Date().toISOString();

      persistState();
      syncRegistrationAndBrandingUI();
      updateCloudBanner();
      const res = Supa ? await Supa.upsertPortalSettings(appData.settings, appData.settings) : { synced: false };
      showToast(res.synced ? 'NovaQuiz settings saved & synced live.' : 'NovaQuiz settings saved.', 'success');
    });

    document.getElementById('btn-reset-defaults').addEventListener('click', () => {
      openConfirmModal('Load 50 Default IT Questions?', 'Restore the 50 bilingual English + Hindi IT Skills questions into the IT Skills bank.', 'Load Questions', false, () => {
        appData.courseBanks.it = JSON.parse(JSON.stringify(DEFAULT_IT_QUESTIONS));
        if (appData.selectedCourse === 'it') {
          appData.questions = appData.courseBanks.it;
        }
        appData.activeDate = Core.getLocalDateStr();
        appData.bankUpdatedAt = appData.bankUpdatedAt || { it: '', soft: '', tailoring: '' };
        appData.bankUpdatedAt.it = new Date().toISOString();
        persistState();
        renderAdminCourseCards();
        renderAdminQuestions();
        syncRegistrationAndBrandingUI();
        publishCourseBankToCloud('it', true);
        showToast('50 bilingual IT Skills questions restored!', 'success');
      });
    });

    document.getElementById('confirm-cancel-btn').addEventListener('click', closeConfirmModal);
    document.getElementById('confirm-ok-btn').addEventListener('click', () => {
      const cb = confirmCallback;
      closeConfirmModal();
      if (typeof cb === 'function') cb();
    });
  }

  function init() {
    const loadResult = Core.loadOrMigrateState(window.localStorage, DEFAULT_IT_QUESTIONS, Core.getLocalDateStr());
    appData = loadResult.state;

    // Deep link query param support (?course=it|soft|tailoring or ?view=activity)
    const params = new URLSearchParams(window.location.search);
    const courseParam = params.get('course');
    if (courseParam && ['it', 'soft', 'tailoring'].includes(courseParam.toLowerCase())) {
      appData.selectedCourse = courseParam.toLowerCase();
      appData.questions = appData.courseBanks[appData.selectedCourse] || [];
    }

    bindEvents();
    selectCourse(appData.selectedCourse);
    if (Supa && Supa.resolveConfig(appData.settings).configured) {
      isInitialCloudSyncPending = true;
      initialCloudSyncPromise = syncCourseBanksFromCloud();
    }
    syncRegistrationAndBrandingUI();

    if (loadResult.migrated) {
      showToast('Existing student records migrated to NovaQuiz seamlessly.', 'success');
    }

    // Auto-restore unfinished quiz if active
    const restoredQuiz = Core.restoreActiveQuizState(appData.activeQuiz);
    if (restoredQuiz) {
      appData.activeQuiz = restoredQuiz;
      mountActiveQuizView();
      showToast(`Resumed Question ${restoredQuiz.currentIndex + 1} of ${restoredQuiz.questions.length}.`, 'info');
      return;
    }

    if (params.get('view') === 'activity') {
      renderStudentActivityDashboard();
      showView('view-student-activity');
      return;
    }

    showView('view-student-register');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
}());
