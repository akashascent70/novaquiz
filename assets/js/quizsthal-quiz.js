(function () {
  'use strict';

  const Core = window.QuizSthalCore;
  const Supa = window.QuizSthalSupabase;
  const Shell = window.QuizSthalShell;

  let activeQuizCatalog = [];
  let selectedQuizMeta = null;
  let loadedQuestionsMap = new Map();
  let timerInterval = null;
  let lastResultAttempt = null;
  let resultReviewFilter = 'all';
  let historyGuardPushed = false;
  let currentCategoryFilter = 'All';

  function getCourseBankFallback(quizId) {
    const st = Shell.getState();
    if (st.courseBanks && Array.isArray(st.courseBanks[quizId]) && st.courseBanks[quizId].length > 0) {
      return st.courseBanks[quizId];
    }
    return [];
  }

  async function loadQuestionsForQuiz(quizMeta) {
    const qid = quizMeta.id;
    const st = Shell.getState();
    const cfg = Supa ? Supa.resolveConfig(st.settings) : { configured: false };

    // 1. Try secure Edge Function fetch-quiz-paper (strips correctIndex server-side)
    if (cfg.configured) {
      const paper = await Supa.fetchQuizPaper(qid, st.settings);
      if (paper && paper.ok && Array.isArray(paper.questions) && paper.questions.length > 0) {
        loadedQuestionsMap.set(qid, paper.questions);
        return paper.questions;
      }
    }

    // 2. Try local synced course bank (includes admin-uploaded or Supabase-synced banks)
    const bankLocal = getCourseBankFallback(qid);
    if (bankLocal.length > 0) {
      loadedQuestionsMap.set(qid, bankLocal);
      return bankLocal;
    }

    // 3. Lazy-load static JSON bank on demand
    if (quizMeta.dataFile) {
      try {
        const list = await Shell.fetchJson(quizMeta.dataFile);
        const normalized = Core.sanitizeCourseBank(list);
        if (normalized.length > 0) {
          loadedQuestionsMap.set(qid, normalized);
          return normalized;
        }
      } catch {}
    }

    if (qid === 'it' && Array.isArray(window.QUIZSTHAL_IT_QUESTIONS)) {
      loadedQuestionsMap.set(qid, window.QUIZSTHAL_IT_QUESTIONS);
      return window.QUIZSTHAL_IT_QUESTIONS;
    }
    return [];
  }

  async function syncPublishedQuizzesAndBanks() {
    const st = Shell.getState();
    activeQuizCatalog = (st.quizzes || Core.DEFAULT_QUIZZES).filter((q) => q.isPublished !== false);
    const cfg = Supa ? Supa.resolveConfig(st.settings) : { configured: false };
    if (!cfg.configured || !Supa) return;

    const cloudRes = await Supa.fetchCloudBanksAndSettings(st.settings);
    if (cloudRes && cloudRes.ok) {
      const merged = Core.applyCloudSyncPayload(st, cloudRes);
      if (merged.changed) {
        Shell.saveState(merged.state);
      }
    }
  }

  function showQuizView(viewId) {
    ['quiz-view-catalog', 'quiz-view-instructions', 'quiz-view-live', 'quiz-view-result'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.classList.toggle('hidden', id !== viewId);
    });
  }

  function renderCategoryFilters() {
    const container = document.getElementById('quiz-category-filters');
    if (!container) return;
    const cats = ['All', ...Array.from(new Set(activeQuizCatalog.map((q) => q.category)))];
    container.innerHTML = cats.map((cat) => {
      const active = cat === currentCategoryFilter;
      return `<button type="button" data-quiz-cat="${Shell.escapeHtml(cat)}" class="px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${active ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'}">${Shell.escapeHtml(cat)}</button>`;
    }).join('');
  }

  function renderQuizCatalog() {
    const st = Shell.getState();
    const grid = document.getElementById('quiz-catalog-grid');
    if (!grid) return;

    renderCategoryFilters();
    renderResumeBanner();

    const filtered = activeQuizCatalog.filter((q) => currentCategoryFilter === 'All' || q.category === currentCategoryFilter);
    grid.innerHTML = filtered.map((q) => {
      const bankCount = (st.courseBanks && st.courseBanks[q.id] && st.courseBanks[q.id].length) || q.questionLimit || 'Dynamic';
      const badgeCls = q.isPractice ? 'bg-teal-50 text-teal-700 border-teal-200' : 'bg-indigo-50 text-indigo-700 border-indigo-200';
      return `
        <article class="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between gap-4">
          <div>
            <div class="flex items-center justify-between gap-2 mb-2.5">
              <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${badgeCls}">${Shell.escapeHtml(q.category)}</span>
              <span class="text-xs font-semibold text-slate-500">${q.durationMinutes} mins • Pass ${q.passPercent}%</span>
            </div>
            <h3 class="text-base sm:text-lg font-extrabold text-slate-900 leading-snug">${Shell.escapeHtml(q.title)}</h3>
            ${q.titleHi ? `<div class="text-xs font-medium text-indigo-700 mt-0.5">${Shell.escapeHtml(q.titleHi)}</div>` : ''}
            <p class="text-xs sm:text-sm text-slate-600 mt-2 leading-relaxed">${Shell.escapeHtml(q.description)}</p>
          </div>
          <div class="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
            <span class="text-xs font-semibold text-slate-500">${bankCount} Questions</span>
            <button type="button" data-open-quiz="${Shell.escapeHtml(q.id)}" class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold transition-colors">
              Open Quiz →
            </button>
          </div>
        </article>
      `;
    }).join('');

    renderRecentHistory();
  }

  function renderResumeBanner() {
    const banner = document.getElementById('quiz-resume-banner');
    if (!banner) return;
    const st = Shell.getState();
    const saved = Core.restoreActiveQuizState(st.activeQuiz);
    if (!saved) {
      banner.classList.add('hidden');
      return;
    }
    banner.classList.remove('hidden');
    const answered = saved.answers.filter((a) => a !== null).length;
    const mins = Math.floor(saved.remainingSeconds / 60);
    const secs = saved.remainingSeconds % 60;
    document.getElementById('quiz-resume-meta').textContent =
      `${saved.quizTitle} • Q${saved.currentIndex + 1}/${saved.questions.length} • ${answered} answered • ${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')} left`;
  }

  function renderRecentHistory() {
    const listEl = document.getElementById('quiz-history-list');
    if (!listEl) return;
    const st = Shell.getState();
    const session = st.studentSession;
    const attempts = (st.attempts || []).filter((a) => {
      if (!session) return true;
      if (session.id && a.userId) return a.userId === session.id;
      if (session.phone && a.phone) return a.phone === session.phone;
      return true;
    }).slice(0, 6);

    if (attempts.length === 0) {
      listEl.innerHTML = '<p class="text-sm text-slate-500 py-4 text-center">No quiz attempts recorded yet. Select any quiz above to begin!</p>';
      return;
    }
    listEl.innerHTML = attempts.map((a) => `
      <div class="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border border-slate-200 bg-white">
        <div>
          <div class="flex items-center gap-2">
            <span class="font-bold text-sm text-slate-900">${Shell.escapeHtml(a.course)}</span>
            <span class="px-2 py-0.5 rounded-full text-[11px] font-bold ${a.passed ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}">${a.passed ? 'PASS' : 'FAIL'}</span>
            ${a.serverVerified ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50 text-indigo-700">Server Verified</span>' : ''}
          </div>
          <div class="text-xs text-slate-500 mt-1">
            ${Shell.escapeHtml(a.studentName)} • Score: <strong class="text-slate-800">${a.score}/${a.total} (${a.percentage}%)</strong> • ${Shell.escapeHtml(a.submittedAt)}
          </div>
        </div>
        <div class="flex items-center gap-2">
          <button type="button" data-review-attempt="${Shell.escapeHtml(a.id)}" class="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold">View Result</button>
          ${a.passed ? `<button type="button" data-cert-attempt="${Shell.escapeHtml(a.id)}" class="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold">Certificate PDF</button>` : ''}
        </div>
      </div>
    `).join('');
  }

  async function openQuizInstructions(quizId) {
    const meta = activeQuizCatalog.find((q) => q.id === quizId) || activeQuizCatalog[0];
    if (!meta) return;
    selectedQuizMeta = meta;
    showQuizView('quiz-view-instructions');

    document.getElementById('inst-quiz-category').textContent = meta.category;
    document.getElementById('inst-quiz-title').textContent = meta.title;
    document.getElementById('inst-quiz-desc').textContent = meta.description;
    document.getElementById('inst-time').textContent = `${meta.durationMinutes} Minutes`;
    document.getElementById('inst-pass').textContent = `${meta.passPercent}%`;
    document.getElementById('inst-q-count').textContent = 'Loading...';

    const st = Shell.getState();
    const guestFields = document.getElementById('inst-guest-fields');
    const signedInfo = document.getElementById('inst-signedin-info');
    if (st.studentSession && st.studentSession.name) {
      guestFields.classList.add('hidden');
      signedInfo.classList.remove('hidden');
      document.getElementById('inst-signedin-name').textContent = `${st.studentSession.fullName || st.studentSession.name} (${st.studentSession.phone || st.studentSession.email})`;
      document.getElementById('inst-reg-name').required = false;
      document.getElementById('inst-reg-phone').required = false;
    } else {
      guestFields.classList.remove('hidden');
      signedInfo.classList.add('hidden');
      document.getElementById('inst-reg-name').required = true;
      document.getElementById('inst-reg-phone').required = true;
    }

    const questions = await loadQuestionsForQuiz(meta);
    const limit = Core.getEffectiveQuestionCount({ questionsPerQuiz: meta.questionLimit || st.settings.questionsPerQuiz }, questions.length);
    document.getElementById('inst-q-count').textContent = `${limit} Questions`;
    document.getElementById('inst-start-btn').disabled = limit === 0;
  }

  function pushQuizHistoryGuard() {
    if (historyGuardPushed) return;
    try {
      window.history.pushState({ quizsthalGuard: true }, '', window.location.href);
      historyGuardPushed = true;
    } catch {}
  }

  function mountLiveQuiz() {
    const st = Shell.getState();
    const qState = st.activeQuiz;
    if (!qState) return;
    document.getElementById('live-quiz-title').textContent = qState.quizTitle;
    document.getElementById('live-quiz-student').textContent = `${qState.student.name}${qState.student.phone ? ' • ' + qState.student.phone : ''}`;
    const backAlert = document.getElementById('live-back-alert');
    if (backAlert) backAlert.classList.add('hidden');
    pushQuizHistoryGuard();
    showQuizView('quiz-view-live');
    renderLiveQuestion();
    startTimer();
  }

  function startTimer() {
    clearInterval(timerInterval);
    updateTimerDisplay();
    timerInterval = setInterval(() => {
      const st = Shell.getState();
      if (!st.activeQuiz || document.getElementById('quiz-view-live').classList.contains('hidden')) {
        clearInterval(timerInterval);
        timerInterval = null;
        return;
      }
      const { activeQuiz, expired } = Core.tickActiveQuizTimer(st.activeQuiz);
      st.activeQuiz = activeQuiz;
      Shell.saveState(st);
      updateTimerDisplay();
      if (expired) {
        clearInterval(timerInterval);
        timerInterval = null;
        Shell.showToast('Time is up! Submitting your quiz automatically.', 'info');
        submitActiveQuiz();
      }
    }, 1000);
  }

  function updateTimerDisplay() {
    const st = Shell.getState();
    if (!st.activeQuiz) return;
    const sec = Math.max(0, Number(st.activeQuiz.remainingSeconds || 0));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    const el = document.getElementById('live-timer-text');
    const box = document.getElementById('live-timer-box');
    if (el) el.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    if (box) {
      box.className = sec <= 60
        ? 'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 border border-rose-300 text-rose-700 font-bold text-sm'
        : 'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 font-bold text-sm';
    }
  }

  function renderLiveQuestion() {
    const st = Shell.getState();
    const qState = st.activeQuiz;
    if (!qState) return;
    const idx = qState.currentIndex;
    const total = qState.questions.length;
    const q = qState.questions[idx];
    const chosen = qState.answers[idx];
    const isMarked = Boolean(qState.markedForReview[idx]);

    document.getElementById('live-progress-label').textContent = `Question ${idx + 1} of ${total}`;
    document.getElementById('live-topic-badge').textContent = q.topic || 'General';
    document.getElementById('live-progress-bar').style.width = `${Math.round(((idx + 1) / total) * 100)}%`;
    document.getElementById('live-question-prompt').textContent = `${idx + 1}. ${q.prompt}`;

    const markBtn = document.getElementById('live-mark-btn');
    markBtn.setAttribute('aria-pressed', String(isMarked));
    markBtn.className = isMarked
      ? 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-100 text-amber-900 border border-amber-300'
      : 'px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 border border-slate-200';
    markBtn.textContent = isMarked ? 'Marked for Review' : 'Mark for Review';

    const letters = ['A', 'B', 'C', 'D'];
    document.getElementById('live-options-list').innerHTML = q.choices.map((opt, i) => {
      const sel = chosen === i;
      return `
        <button type="button" data-option-idx="${i}" aria-pressed="${sel}" class="option-card w-full text-left p-4 rounded-xl border-2 flex items-center gap-3.5 ${sel ? 'selected' : 'border-slate-200 bg-white'}">
          <span class="w-8 h-8 rounded-lg flex items-center justify-center font-bold text-sm shrink-0 ${sel ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700'}">${letters[i]}</span>
          <span class="text-sm sm:text-base font-medium text-slate-800">${Shell.escapeHtml(opt)}</span>
        </button>
      `;
    }).join('');

    document.getElementById('live-prev-btn').disabled = idx === 0;
    document.getElementById('live-next-btn').textContent = idx === total - 1 ? 'Submit Quiz →' : 'Next →';
    renderPalette();
  }

  function renderPalette() {
    const st = Shell.getState();
    const qState = st.activeQuiz;
    if (!qState) return;
    const total = qState.questions.length;
    const answeredCount = qState.answers.filter((a) => a !== null).length;
    const markedCount = qState.markedForReview.filter(Boolean).length;
    document.getElementById('live-palette-summary').textContent = `${answeredCount}/${total} Answered • ${markedCount} Marked`;

    document.getElementById('live-palette-grid').innerHTML = qState.questions.map((_, i) => {
      const isCurrent = i === qState.currentIndex;
      const isAnswered = qState.answers[i] !== null;
      const isMarked = Boolean(qState.markedForReview[i]);
      let cls = 'bg-slate-100 text-slate-700 border-slate-200';
      if (isCurrent) cls = 'bg-indigo-600 text-white border-indigo-600 ring-2 ring-indigo-300';
      else if (isAnswered && isMarked) cls = 'bg-emerald-500 text-white border-amber-400 ring-2 ring-amber-300';
      else if (isMarked) cls = 'bg-amber-100 text-amber-900 border-amber-400';
      else if (isAnswered) cls = 'bg-emerald-500 text-white border-emerald-500';
      return `<button type="button" data-palette-idx="${i}" class="h-8 rounded-lg border text-xs font-bold ${cls}">${i + 1}</button>`;
    }).join('');
  }

  async function submitActiveQuiz() {
    const st = Shell.getState();
    const qState = st.activeQuiz;
    if (!qState) return;
    clearInterval(timerInterval);
    timerInterval = null;

    const durationSeconds = Math.max(0, Math.round(Number(qState.totalSeconds || 0) - Math.max(0, Number(qState.remainingSeconds || 0))));
    const answersForServer = qState.questions.map((q, i) => ({
      id: q.id,
      selected: qState.answers[i] !== undefined && qState.answers[i] !== null ? Number(qState.answers[i]) : null,
      marked: Boolean(qState.markedForReview[i]),
    }));

    let attempt = null;

    // Try authoritative server-side scoring first
    const cfg = Supa ? Supa.resolveConfig(st.settings) : { configured: false };
    if (cfg.configured && Supa) {
      const syncRes = await Supa.submitAttempt({
        quizId: qState.course,
        courseId: qState.course,
        studentName: qState.student.name,
        phone: qState.student.phone || '0000000000',
        durationSeconds,
        answers: answersForServer,
      }, st.settings);

      if (syncRes && syncRes.synced && syncRes.remoteRecord) {
        attempt = Core.normalizeAttempt({
          ...syncRes.remoteRecord,
          syncedToCloud: true,
          server_verified: true,
        });
      }
    }

    // Local evaluation fallback (only when offline or Edge Function unavailable)
    if (!attempt) {
      const fullLocalPool = loadedQuestionsMap.get(qState.course) || getCourseBankFallback(qState.course);
      const keyMap = new Map((fullLocalPool || []).map((q) => [q.id, q.correctIndex]));
      const hydratedQs = qState.questions.map((q) => ({
        ...q,
        correctIndex: Number.isInteger(q.correctIndex) && q.correctIndex >= 0 ? q.correctIndex : (keyMap.get(q.id) ?? -1),
      }));
      attempt = Core.evaluateQuizAttempt({
        student: qState.student,
        courseId: qState.course,
        questions: hydratedQs,
        answers: qState.answers,
        markedForReview: qState.markedForReview,
        passPercent: qState.passPercent || st.settings.passPercent,
        totalSeconds: qState.totalSeconds,
        remainingSeconds: qState.remainingSeconds,
        now: new Date(),
      });
    }

    st.attempts.unshift(attempt);
    st.activeQuiz = null;
    historyGuardPushed = false;
    Shell.saveState(st);

    lastResultAttempt = attempt;
    resultReviewFilter = 'all';
    renderResultView(attempt);
    showQuizView('quiz-view-result');
  }

  function renderResultView(attempt) {
    if (!attempt) return;
    const pill = document.getElementById('res-status-pill');
    const title = document.getElementById('res-headline');
    const sub = document.getElementById('res-subline');
    pill.textContent = attempt.passed ? 'PASSED' : 'NEEDS PRACTICE';
    pill.className = attempt.passed
      ? 'inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-700 mb-2'
      : 'inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-700 mb-2';
    title.textContent = attempt.passed ? `Well Done, ${attempt.studentName}!` : `Keep Practicing, ${attempt.studentName}!`;
    sub.textContent = `${attempt.course} • Completed in ${Core.formatDuration(attempt.durationSeconds)}${attempt.serverVerified ? ' • Server Verified Score' : ''}`;

    document.getElementById('res-score').textContent = `${attempt.score} / ${attempt.total}`;
    document.getElementById('res-percent').textContent = `${attempt.percentage}%`;
    document.getElementById('res-correct').textContent = String(attempt.score);
    document.getElementById('res-wrong').textContent = String(attempt.total - attempt.score);

    const certBtn = document.getElementById('res-claim-cert-btn');
    if (certBtn) {
      certBtn.classList.toggle('hidden', !attempt.passed);
    }

    const topicsEl = document.getElementById('res-topic-breakdown');
    topicsEl.innerHTML = (attempt.topicBreakdown || []).map((t) => `
      <div>
        <div class="flex justify-between text-xs font-semibold text-slate-700 mb-1">
          <span>${Shell.escapeHtml(t.topic)}</span>
          <span>${t.correct}/${t.total} (${t.percentage}%)</span>
        </div>
        <div class="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
          <div class="h-full ${t.percentage >= 50 ? 'bg-emerald-500' : 'bg-amber-500'} rounded-full" style="width:${t.percentage}%"></div>
        </div>
      </div>
    `).join('');

    renderResultAnswers();
  }

  function renderResultAnswers() {
    if (!lastResultAttempt) return;
    document.querySelectorAll('[data-res-filter]').forEach((btn) => {
      const active = btn.getAttribute('data-res-filter') === resultReviewFilter;
      btn.className = active
        ? 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white'
        : 'px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 border border-slate-200 hover:bg-slate-50';
    });

    const letters = ['A', 'B', 'C', 'D'];
    const filtered = (lastResultAttempt.answers || []).map((item, idx) => ({ item, idx })).filter(({ item }) => {
      if (resultReviewFilter === 'wrong') return item.selected !== item.correctIndex;
      if (resultReviewFilter === 'marked') return Boolean(item.marked);
      return true;
    });

    const container = document.getElementById('res-answer-review');
    if (filtered.length === 0) {
      container.innerHTML = '<p class="text-sm text-slate-500 py-4 text-center">No questions match this filter.</p>';
      return;
    }

    container.innerHTML = filtered.map(({ item, idx }) => {
      const hasKey = Number.isInteger(item.correctIndex) && item.correctIndex >= 0;
      const isCorrect = hasKey && item.selected === item.correctIndex;
      const selTxt = item.selected !== null && item.selected !== undefined && item.choices[item.selected]
        ? `${letters[item.selected]}. ${Shell.escapeHtml(item.choices[item.selected])}`
        : 'Not Answered';
      const corTxt = hasKey && item.choices[item.correctIndex]
        ? `${letters[item.correctIndex]}. ${Shell.escapeHtml(item.choices[item.correctIndex])}`
        : 'Server-Verified';
      return `
        <div class="p-4 rounded-xl border ${isCorrect ? 'border-emerald-200 bg-emerald-50/40' : 'border-rose-200 bg-rose-50/40'}">
          <div class="flex items-start justify-between gap-2 mb-1.5">
            <div class="font-semibold text-sm text-slate-900">${idx + 1}. ${Shell.escapeHtml(item.prompt)}</div>
            <span class="shrink-0 px-2 py-0.5 rounded text-xs font-bold ${isCorrect ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}">${isCorrect ? 'Correct' : 'Wrong'}</span>
          </div>
          <div class="text-xs space-y-1">
            <div class="${isCorrect ? 'text-emerald-700 font-semibold' : 'text-rose-700 font-semibold'}">Your Answer: ${selTxt}</div>
            ${!isCorrect && hasKey ? `<div class="text-emerald-700 font-semibold">Correct Answer: ${corTxt}</div>` : ''}
          </div>
        </div>
      `;
    }).join('');
  }

  async function issueAndPreviewCertificateForAttempt(attempt) {
    if (!attempt || !attempt.passed) {
      return Shell.showToast('Pass the quiz to unlock a certificate.', 'warning');
    }
    const st = Shell.getState();
    let certRecord = null;

    // Request real backend certificate if authenticated with Supabase
    if (Supa && st.studentSession && st.studentSession.accessToken) {
      const res = await Supa.issueCertificate(attempt.courseId, st.settings);
      if (res && res.ok && res.certificate) {
        certRecord = res.certificate;
      }
    }

    if (!certRecord) {
      const existing = (st.certificates || []).find((c) => c.attempt_id === attempt.id || (c.course_id === attempt.courseId && c.student_name === attempt.studentName));
      if (existing) {
        certRecord = existing;
      } else {
        const seq = String((st.certificates || []).length + 101).padStart(6, '0');
        certRecord = {
          certificate_number: `QS-${new Date().getFullYear()}-${seq}`,
          attempt_id: attempt.id,
          user_id: st.studentSession ? st.studentSession.id : null,
          student_name: attempt.studentName,
          course_id: attempt.courseId,
          course_title: attempt.course,
          template_type: attempt.courseId === 'challenge-30-final' ? 'challenge_30' : (attempt.courseId === 'cb-final' ? 'computer_basics' : (attempt.courseId === 'ms-office-final' ? 'ms_office' : 'course_assessment')),
          duration_label: 'Verified Assessment',
          score: attempt.score,
          total: attempt.total,
          percentage: attempt.percentage,
          grade: Core.computeGrade(attempt.percentage),
          issued_at: attempt.submittedIso || new Date().toISOString(),
          status: 'valid',
        };
      }
    }

    st.certificates = st.certificates || [];
    if (!st.certificates.some((c) => c.certificate_number === certRecord.certificate_number)) {
      st.certificates.unshift(certRecord);
      Shell.saveState(st);
    }

    if (window.QuizSthalCertificate) {
      window.QuizSthalCertificate.openCertificatePreview(certRecord);
    }
  }

  function bindEvents() {
    window.addEventListener('popstate', () => {
      const st = Shell.getState();
      if (st.activeQuiz && !document.getElementById('quiz-view-live').classList.contains('hidden')) {
        historyGuardPushed = false;
        pushQuizHistoryGuard();
        document.getElementById('live-back-alert').classList.remove('hidden');
        Shell.showToast('Active quiz progress auto-saved.', 'warning');
      }
    });

    document.getElementById('quiz-category-filters').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-quiz-cat]');
      if (!btn) return;
      currentCategoryFilter = btn.getAttribute('data-quiz-cat');
      renderQuizCatalog();
    });

    document.getElementById('quiz-catalog-grid').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-open-quiz]');
      if (btn) openQuizInstructions(btn.getAttribute('data-open-quiz'));
    });

    document.getElementById('quiz-history-list').addEventListener('click', (e) => {
      const st = Shell.getState();
      const revBtn = e.target.closest('[data-review-attempt]');
      if (revBtn) {
        const att = (st.attempts || []).find((a) => a.id === revBtn.getAttribute('data-review-attempt'));
        if (att) {
          lastResultAttempt = att;
          renderResultView(att);
          showQuizView('quiz-view-result');
        }
        return;
      }
      const certBtn = e.target.closest('[data-cert-attempt]');
      if (certBtn) {
        const att = (st.attempts || []).find((a) => a.id === certBtn.getAttribute('data-cert-attempt'));
        if (att) issueAndPreviewCertificateForAttempt(att);
      }
    });

    document.getElementById('quiz-resume-btn').addEventListener('click', () => {
      const st = Shell.getState();
      const restored = Core.restoreActiveQuizState(st.activeQuiz);
      if (!restored) return Shell.showToast('No valid unfinished quiz found.', 'info');
      st.activeQuiz = restored;
      Shell.saveState(st);
      mountLiveQuiz();
    });

    document.getElementById('quiz-discard-btn').addEventListener('click', () => {
      Shell.openConfirmModal('Discard Saved Quiz?', 'Your unfinished answers and timer will be cleared.', 'Discard', true, () => {
        const st = Shell.getState();
        st.activeQuiz = null;
        Shell.saveState(st);
        renderResumeBanner();
      });
    });

    document.getElementById('inst-back-btn').addEventListener('click', () => {
      showQuizView('quiz-view-catalog');
      renderQuizCatalog();
    });

    document.getElementById('inst-start-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!selectedQuizMeta) return;
      const st = Shell.getState();
      let student = st.studentSession;
      if (!student || !student.name) {
        const name = document.getElementById('inst-reg-name').value.trim();
        const phone = Core.normalizePhone(document.getElementById('inst-reg-phone').value);
        const email = Core.normalizeEmail(document.getElementById('inst-reg-email').value);
        if (name.length < 2 || !phone) {
          return Shell.showToast('Enter your full name and 10-digit mobile number.', 'error');
        }
        const prof = Shell.registerLocalStudentRecord({
          full_name: name,
          email: email || `${phone}@student.quizsthal.local`,
          mobile_number: phone,
        });
        student = { id: prof.id, name: prof.full_name, fullName: prof.full_name, email: prof.email, phone, mobileNumber: phone, role: 'student', loggedInAt: new Date().toISOString() };
        st.studentSession = student;
        Shell.saveState(st);
        Shell.updateHeaderSessionUI();
      }

      const pool = await loadQuestionsForQuiz(selectedQuizMeta);
      if (pool.length === 0) return Shell.showToast('No questions available for this quiz yet.', 'error');

      st.activeQuiz = Core.createActiveQuizState({
        student,
        courseId: selectedQuizMeta.id,
        quizTitle: selectedQuizMeta.title,
        questionPool: pool,
        settings: {
          timerMinutes: selectedQuizMeta.durationMinutes || st.settings.timerMinutes,
          passPercent: selectedQuizMeta.passPercent || st.settings.passPercent,
          questionsPerQuiz: selectedQuizMeta.questionLimit || st.settings.questionsPerQuiz,
          shuffleQuestions: st.settings.shuffleQuestions,
        },
      });
      Shell.saveState(st);
      mountLiveQuiz();
    });

    document.getElementById('live-options-list').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-option-idx]');
      const st = Shell.getState();
      if (!btn || !st.activeQuiz) return;
      st.activeQuiz.answers[st.activeQuiz.currentIndex] = Number(btn.getAttribute('data-option-idx'));
      st.activeQuiz.lastSavedTimestamp = Date.now();
      Shell.saveState(st);
      renderLiveQuestion();
    });

    document.getElementById('live-palette-grid').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-palette-idx]');
      const st = Shell.getState();
      if (!btn || !st.activeQuiz) return;
      st.activeQuiz.currentIndex = Number(btn.getAttribute('data-palette-idx'));
      Shell.saveState(st);
      renderLiveQuestion();
    });

    document.getElementById('live-prev-btn').addEventListener('click', () => {
      const st = Shell.getState();
      if (st.activeQuiz && st.activeQuiz.currentIndex > 0) {
        st.activeQuiz.currentIndex -= 1;
        Shell.saveState(st);
        renderLiveQuestion();
      }
    });

    document.getElementById('live-next-btn').addEventListener('click', () => {
      const st = Shell.getState();
      if (!st.activeQuiz) return;
      if (st.activeQuiz.currentIndex < st.activeQuiz.questions.length - 1) {
        st.activeQuiz.currentIndex += 1;
        Shell.saveState(st);
        renderLiveQuestion();
      } else {
        promptSubmit();
      }
    });

    document.getElementById('live-clear-btn').addEventListener('click', () => {
      const st = Shell.getState();
      if (!st.activeQuiz) return;
      st.activeQuiz.answers[st.activeQuiz.currentIndex] = null;
      Shell.saveState(st);
      renderLiveQuestion();
    });

    document.getElementById('live-mark-btn').addEventListener('click', () => {
      const st = Shell.getState();
      if (!st.activeQuiz) return;
      const idx = st.activeQuiz.currentIndex;
      st.activeQuiz.markedForReview[idx] = !st.activeQuiz.markedForReview[idx];
      Shell.saveState(st);
      renderLiveQuestion();
    });

    document.getElementById('live-pause-btn').addEventListener('click', () => {
      clearInterval(timerInterval);
      timerInterval = null;
      showQuizView('quiz-view-catalog');
      renderQuizCatalog();
      Shell.showToast('Quiz paused and auto-saved.', 'info');
    });

    document.getElementById('live-submit-btn').addEventListener('click', promptSubmit);

    function promptSubmit() {
      const st = Shell.getState();
      if (!st.activeQuiz) return;
      const unanswered = st.activeQuiz.answers.filter((a) => a === null).length;
      const msg = unanswered > 0
        ? `You have ${unanswered} unanswered question(s). Submit quiz now?`
        : 'All questions answered. Submit your quiz now?';
      Shell.openConfirmModal('Submit Quiz?', msg, 'Yes, Submit', false, submitActiveQuiz);
    }

    document.getElementById('res-back-catalog-btn').addEventListener('click', () => {
      showQuizView('quiz-view-catalog');
      renderQuizCatalog();
    });

    document.getElementById('res-claim-cert-btn').addEventListener('click', () => {
      if (lastResultAttempt) issueAndPreviewCertificateForAttempt(lastResultAttempt);
    });

    document.querySelectorAll('[data-res-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        resultReviewFilter = btn.getAttribute('data-res-filter') || 'all';
        renderResultAnswers();
      });
    });
  }

  async function initQuizPage() {
    await syncPublishedQuizzesAndBanks();
    bindEvents();
    const st = Shell.getState();

    const params = new URLSearchParams(window.location.search);
    const requestedQuiz = params.get('quiz') || params.get('course') || params.get('category');

    const restored = Core.restoreActiveQuizState(st.activeQuiz);
    if (restored && (!requestedQuiz || restored.course === Core.normalizeCourseId(requestedQuiz))) {
      st.activeQuiz = restored;
      Shell.saveState(st);
      mountLiveQuiz();
      return;
    }

    if (requestedQuiz) {
      const norm = Core.normalizeCourseId(requestedQuiz);
      const found = activeQuizCatalog.find((q) => q.id === norm);
      if (found) {
        await openQuizInstructions(found.id);
        return;
      }
    }

    showQuizView('quiz-view-catalog');
    renderQuizCatalog();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initQuizPage);
  else initQuizPage();
}());
