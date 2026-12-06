(function () {
  'use strict';

  const Core = window.QuizSthalCore;
  const Supa = window.QuizSthalSupabase;
  const Shell = window.QuizSthalShell;

  const BASE_COURSE_CARDS = [
    { id: 'computer-basics', title: 'Computer Basics: Zero to Hero', totalLessons: 18, url: 'learn/computer-basics/' },
    { id: '30-days-challenge', title: '30 Days Computer Challenge', totalLessons: 30, url: 'learn/30-days-challenge/' },
    { id: 'ms-office', title: 'Complete MS Office Course', totalLessons: 24, url: 'learn/ms-office/' },
  ];
  let extraCourseCards = [];

  function renderDashboard() {
    const st = Shell.getState();
    const session = st.studentSession;
    const gate = document.getElementById('dash-auth-gate');
    const body = document.getElementById('dash-main-content');

    if (!session || (!session.name && !session.email)) {
      gate.classList.remove('hidden');
      body.classList.add('hidden');
      return;
    }

    gate.classList.add('hidden');
    body.classList.remove('hidden');

    document.getElementById('dash-welcome-name').textContent = `Welcome, ${session.fullName || session.name}`;
    document.getElementById('dash-profile-meta').textContent = `${session.email || 'Student Account'}${session.phone ? ' • ' + session.phone : ''}`;

    // Resume Learning shortcut
    const resumeTarget = st.lastLearningTarget || { courseId: '30-days-challenge', url: 'learn/30-days-challenge/', label: 'Start 30 Days Computer Challenge' };
    const resumeBtn = document.getElementById('dash-resume-btn');
    const resumeText = document.getElementById('dash-resume-label');
    if (resumeBtn) resumeBtn.href = Shell.resolveAssetUrl(resumeTarget.url || 'learn/');
    if (resumeText) resumeText.textContent = resumeTarget.label || 'Continue your active roadmap';

    // 30-Day Challenge summary
    const challengeProg = Core.computeCourseProgress('30-days-challenge', 30, st.lessonProgress);
    const unlockedDay = Core.getChallengeUnlockedDay((st.lessonProgress && st.lessonProgress['30-days-challenge']) || {});
    document.getElementById('dash-challenge-days').textContent = `${challengeProg.completedCount} / 30 Days`;
    document.getElementById('dash-challenge-bar').style.width = `${challengeProg.percentage}%`;
    document.getElementById('dash-challenge-hint').textContent = challengeProg.completedCount >= 30
      ? 'All 30 days completed! Take Day 30 Final Assessment to unlock certificate.'
      : `Current unlocked day: Day ${unlockedDay}`;

    // Enrolled Learning Paths
    const coursesWrap = document.getElementById('dash-courses-list');
    const allCards = [...BASE_COURSE_CARDS, ...extraCourseCards];
    coursesWrap.innerHTML = allCards.map((c) => {
      const prog = Core.computeCourseProgress(c.id, c.totalLessons, st.lessonProgress);
      const elig = Core.checkCertificateEligibility(c.id, st.lessonProgress, st.attempts, session, c.meta || null);
      return `
        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
          <div class="flex items-center justify-between gap-2">
            <h3 class="font-bold text-slate-900 text-sm sm:text-base">${Shell.escapeHtml(c.title)}</h3>
            <span class="text-xs font-extrabold text-indigo-600">${prog.percentage}%</span>
          </div>
          <div class="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
            <div class="h-full bg-indigo-600 rounded-full" style="width:${prog.percentage}%"></div>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
            <span class="text-slate-500">${prog.completedCount}/${c.totalLessons} Lessons Done</span>
            <div class="flex items-center gap-2">
              ${elig.eligible ? `<button type="button" data-claim-course="${c.id}" class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold">Claim Certificate</button>` : ''}
              <a href="${Shell.resolveAssetUrl(c.url)}" class="px-3 py-1.5 rounded-lg border border-indigo-200 text-indigo-700 hover:bg-indigo-50 font-semibold">Open Roadmap →</a>
            </div>
          </div>
        </div>
      `;
    }).join('');

    // Student Quizzes & Recent Results (Strict privacy: filter only current student's attempts)
    const studentAttempts = (st.attempts || []).filter((a) => {
      if (session.id && a.userId) return a.userId === session.id;
      if (session.phone && a.phone) return a.phone === session.phone;
      return String(a.studentName || '').toLowerCase() === String(session.name || '').toLowerCase();
    });

    const quizCountEl = document.getElementById('dash-stat-quizzes');
    const certCountEl = document.getElementById('dash-stat-certs');
    if (quizCountEl) quizCountEl.textContent = String(studentAttempts.length);

    const resultsEl = document.getElementById('dash-results-list');
    if (studentAttempts.length === 0) {
      resultsEl.innerHTML = '<p class="text-sm text-slate-500 py-4 text-center">You have not attempted any quizzes yet. <a href="' + Shell.resolveAssetUrl('quiz/') + '" class="text-indigo-600 font-semibold hover:underline">Take a Quiz →</a></p>';
    } else {
      resultsEl.innerHTML = studentAttempts.slice(0, 8).map((a) => `
        <div class="flex flex-wrap items-center justify-between gap-2 p-3.5 rounded-xl border border-slate-200 bg-slate-50/50">
          <div>
            <div class="font-bold text-sm text-slate-900">${Shell.escapeHtml(a.course)}</div>
            <div class="text-xs text-slate-500">${a.score}/${a.total} (${a.percentage}%) • ${Shell.escapeHtml(a.submittedAt)}</div>
          </div>
          <span class="px-2.5 py-0.5 rounded-full text-xs font-bold ${a.passed ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}">${a.passed ? 'PASS' : 'FAIL'}</span>
        </div>
      `).join('');
    }

    // Earned Certificates
    const myCerts = (st.certificates || []).filter((c) => {
      if (session.id && c.user_id) return c.user_id === session.id;
      return String(c.student_name || '').toLowerCase() === String(session.fullName || session.name || '').toLowerCase();
    });
    if (certCountEl) certCountEl.textContent = String(myCerts.length);

    const certsEl = document.getElementById('dash-certs-list');
    if (myCerts.length === 0) {
      certsEl.innerHTML = '<p class="text-sm text-slate-500 py-4 text-center">Complete a course + final assessment or pass a qualifying quiz to earn your downloadable PDF certificate.</p>';
    } else {
      certsEl.innerHTML = myCerts.map((c) => `
        <div class="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border border-slate-200 bg-white">
          <div>
            <div class="flex items-center gap-2">
              <span class="font-bold text-sm text-slate-900">${Shell.escapeHtml(c.course_title)}</span>
              <span class="font-mono text-[11px] px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-bold">${Shell.escapeHtml(c.certificate_number)}</span>
            </div>
            <div class="text-xs text-slate-500 mt-1">Issued ${Shell.formatDateIN(c.issued_at)} • Score: ${c.score}/${c.total} (${c.percentage}%)</div>
          </div>
          <div class="flex items-center gap-2">
            <button type="button" data-dl-cert="${Shell.escapeHtml(c.certificate_number)}" class="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold">Download PDF</button>
            <a href="${Shell.resolveAssetUrl(`verify/?id=${encodeURIComponent(c.certificate_number)}`)}" class="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold">Verify</a>
          </div>
        </div>
      `).join('');
    }
  }

  async function handleClaimCourseCert(courseId) {
    const st = Shell.getState();
    const session = st.studentSession;
    const matched = [...BASE_COURSE_CARDS, ...extraCourseCards].find((c) => c.id === courseId);
    const elig = Core.checkCertificateEligibility(courseId, st.lessonProgress, st.attempts, session, matched && matched.meta ? matched.meta : null);
    if (!elig.eligible) return Shell.showToast(elig.reason, 'warning');

    let cert = null;
    if (Supa && session && session.accessToken) {
      const res = await Supa.issueCertificate(courseId, st.settings);
      if (res && res.ok && res.certificate) cert = res.certificate;
      else if (res && res.error) return Shell.showToast(res.error, 'error');
    }

    if (!cert) {
      const existing = (st.certificates || []).find((c) => c.course_id === courseId && c.student_name === (session.fullName || session.name));
      if (existing) cert = existing;
      else {
        const seq = String((st.certificates || []).length + 101).padStart(6, '0');
        cert = {
          certificate_number: `QS-${new Date().getFullYear()}-${seq}`,
          user_id: session.id || null,
          student_name: session.fullName || session.name,
          course_id: courseId,
          course_title: elig.rule.title,
          template_type: elig.rule.templateType,
          duration_label: elig.rule.durationLabel,
          score: elig.attempt.score,
          total: elig.attempt.total,
          percentage: elig.attempt.percentage,
          grade: Core.computeGrade(elig.attempt.percentage),
          issued_at: new Date().toISOString(),
          status: 'valid',
        };
      }
    }

    st.certificates = st.certificates || [];
    if (!st.certificates.some((c) => c.certificate_number === cert.certificate_number)) {
      st.certificates.unshift(cert);
      Shell.saveState(st);
    }
    renderDashboard();
    if (window.QuizSthalCertificate) window.QuizSthalCertificate.openCertificatePreview(cert);
  }

  async function initDashboard() {
    await Shell.syncStudentCloudProgress();
    renderDashboard();

    if (Supa) {
      const st = Shell.getState();
      const pubRes = await Supa.fetchPublishedCourses(st.settings);
      const baseSet = new Set([...BASE_COURSE_CARDS.map((c) => c.id), 'other-courses']);
      const extras = (pubRes.rows || []).filter((c) => c && c.is_published && !baseSet.has(c.id));
      if (extras.length > 0) {
        extraCourseCards = extras.map((c) => {
          const cur = c.curriculum && typeof c.curriculum === 'object' ? c.curriculum : {};
          const mods = Array.isArray(cur.modules) ? cur.modules : [];
          const count = mods.reduce((n, m) => n + ((m && Array.isArray(m.lessons) ? m.lessons.filter((l) => l && l.isPublished !== false).length : 0)), 0) || Number(c.total_lessons || 1);
          return {
            id: c.id,
            title: c.title,
            totalLessons: count,
            url: `learn/course/?course=${encodeURIComponent(c.slug || c.id)}`,
            meta: {
              requiredLessons: count,
              finalQuizId: c.final_quiz_id || cur.finalQuizId || c.id,
              title: c.title,
              templateType: c.template_type || cur.templateType || 'course_assessment',
              durationLabel: c.duration_label || 'Self-Paced Track',
            },
          };
        });
        renderDashboard();
      }
    }

    document.getElementById('dash-courses-list').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-claim-course]');
      if (btn) handleClaimCourseCert(btn.getAttribute('data-claim-course'));
    });

    document.getElementById('dash-certs-list').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-dl-cert]');
      if (!btn) return;
      const st = Shell.getState();
      const cert = (st.certificates || []).find((c) => c.certificate_number === btn.getAttribute('data-dl-cert'));
      if (cert && window.QuizSthalCertificate) {
        window.QuizSthalCertificate.openCertificatePreview(cert);
      }
    });

    const editForm = document.getElementById('dash-profile-form');
    if (editForm) {
      const st = Shell.getState();
      if (st.studentSession) {
        document.getElementById('dash-edit-name').value = st.studentSession.fullName || st.studentSession.name || '';
        document.getElementById('dash-edit-phone').value = st.studentSession.phone || '';
      }
      editForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fullName = document.getElementById('dash-edit-name').value.trim();
        const mobileNumber = Core.normalizePhone(document.getElementById('dash-edit-phone').value);
        if (fullName.length < 2 || !mobileNumber) return Shell.showToast('Enter valid name and 10-digit mobile.', 'error');
        const cur = Shell.getState();
        if (!cur.studentSession) return;
        cur.studentSession.name = fullName;
        cur.studentSession.fullName = fullName;
        cur.studentSession.phone = mobileNumber;
        cur.studentSession.mobileNumber = mobileNumber;
        Shell.registerLocalStudentRecord({ id: cur.studentSession.id, full_name: fullName, email: cur.studentSession.email, mobile_number: mobileNumber });
        Shell.saveState(cur);
        if (Supa) await Supa.updateStudentProfile({ fullName, mobileNumber }, cur.settings);
        Shell.updateHeaderSessionUI();
        renderDashboard();
        Shell.showToast('Student profile updated.', 'success');
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initDashboard);
  else initDashboard();
}());
