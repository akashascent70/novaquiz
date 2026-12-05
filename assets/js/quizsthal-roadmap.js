(function () {
  'use strict';

  const Core = window.QuizSthalCore;
  const Supa = window.QuizSthalSupabase;
  const Shell = window.QuizSthalShell;

  let courseData = null;
  let activeCourseId = '';
  let activeLesson = null;
  let currentPracticeAnswers = {};

  function getProgressMap() {
    const st = Shell.getState();
    return (st.lessonProgress && st.lessonProgress[activeCourseId]) || {};
  }

  function getFlatLessons() {
    if (!courseData || !Array.isArray(courseData.modules)) return [];
    const list = [];
    courseData.modules.forEach((mod) => {
      (mod.lessons || []).forEach((lesson) => list.push({ ...lesson, moduleTitle: mod.title }));
    });
    return list;
  }

  function isLessonUnlocked(lesson, flatLessons, progMap) {
    if (activeCourseId !== '30-days-challenge') return true;
    const dayNum = Number(lesson.dayNumber || 1);
    if (dayNum <= 1) return true;
    const prevKey = `day-${String(dayNum - 1).padStart(2, '0')}`;
    return Boolean(progMap[prevKey] && progMap[prevKey].completed);
  }

  function getLessonStatus(lesson, flatLessons, progMap, currentTargetId) {
    if (progMap[lesson.id] && progMap[lesson.id].completed) return 'completed';
    if (!isLessonUnlocked(lesson, flatLessons, progMap)) return 'locked';
    if (lesson.id === currentTargetId) return 'current';
    return 'upcoming';
  }

  function findResumeLesson(flatLessons, progMap) {
    for (const l of flatLessons) {
      if (!progMap[l.id] || !progMap[l.id].completed) return l;
    }
    return flatLessons[flatLessons.length - 1] || null;
  }

  function renderRoadmap() {
    if (!courseData) return;
    const st = Shell.getState();
    const progMap = getProgressMap();
    const flatLessons = getFlatLessons();
    const progStats = Core.computeCourseProgress(activeCourseId, flatLessons.length, st.lessonProgress);
    const resumeLesson = findResumeLesson(flatLessons, progMap);
    const activeTargetId = activeLesson ? activeLesson.id : (resumeLesson ? resumeLesson.id : '');

    document.getElementById('rm-course-title').textContent = courseData.title;
    document.getElementById('rm-course-subtitle').textContent = courseData.subtitle;
    document.getElementById('rm-progress-text').textContent = `${progStats.completedCount} / ${progStats.totalCount} Completed (${progStats.percentage}%)`;
    document.getElementById('rm-progress-bar').style.width = `${progStats.percentage}%`;

    const resumeBtn = document.getElementById('rm-resume-btn');
    if (resumeBtn && resumeLesson) {
      resumeBtn.textContent = progStats.completedCount > 0 ? `Resume: ${resumeLesson.shortTitle || resumeLesson.title}` : `Start: ${resumeLesson.shortTitle || resumeLesson.title}`;
      resumeBtn.onclick = () => selectLesson(resumeLesson.id);
    }

    // Final Assessment + Certificate Card
    const finalQuizBtn = document.getElementById('rm-final-quiz-link');
    if (finalQuizBtn && courseData.finalQuizId) {
      finalQuizBtn.href = Shell.resolveAssetUrl(`quiz/?quiz=${encodeURIComponent(courseData.finalQuizId)}`);
    }
    const certBtn = document.getElementById('rm-claim-cert-btn');
    const certHint = document.getElementById('rm-cert-hint');
    if (certBtn && certHint) {
      const elig = Core.checkCertificateEligibility(activeCourseId, st.lessonProgress, st.attempts, st.studentSession);
      certBtn.disabled = !elig.eligible;
      certHint.textContent = elig.eligible
        ? 'Eligible! Click below to view & download your Landscape A4 PDF Certificate.'
        : elig.reason;
      certBtn.onclick = () => claimCourseCertificate();
    }

    // Static Roadmap.sh-style Connected Module & Node Tree
    const treeEl = document.getElementById('rm-roadmap-tree');
    treeEl.innerHTML = (courseData.modules || []).map((mod, mIdx) => {
      const lessons = mod.lessons || [];
      const modDoneCount = lessons.filter((l) => progMap[l.id] && progMap[l.id].completed).length;

      const nodesHtml = lessons.map((lesson, lIdx) => {
        const status = getLessonStatus(lesson, flatLessons, progMap, activeTargetId);
        const isSelected = activeLesson && activeLesson.id === lesson.id;
        let cardCls = 'border-slate-200 bg-white text-slate-800 hover:border-indigo-400';
        let badgeHtml = '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">Upcoming</span>';
        let dotCls = 'bg-white border-2 border-slate-300 text-slate-500';

        if (status === 'completed') {
          cardCls = 'border-emerald-300 bg-emerald-50/60 text-slate-900 hover:border-emerald-500';
          badgeHtml = '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">Completed</span>';
          dotCls = 'bg-emerald-600 border-2 border-emerald-600 text-white';
        } else if (status === 'current') {
          cardCls = 'border-indigo-500 bg-indigo-50/70 text-slate-900 ring-2 ring-indigo-200';
          badgeHtml = '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-600 text-white">In Progress</span>';
          dotCls = 'bg-indigo-600 border-2 border-indigo-600 text-white';
        } else if (status === 'locked') {
          cardCls = 'border-dashed border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed';
          badgeHtml = '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-600">Locked</span>';
          dotCls = 'bg-slate-200 border-2 border-slate-300 text-slate-500';
        }

        if (isSelected && status !== 'locked') {
          cardCls += ' shadow-sm border-indigo-600';
        }

        const iconText = status === 'completed' ? '✓' : (lesson.dayNumber ? `D${lesson.dayNumber}` : `${lIdx + 1}`);
        return `
          <div class="relative pl-10 pb-3 last:pb-0">
            ${lIdx < lessons.length - 1 ? '<span aria-hidden="true" class="absolute left-[15px] top-8 bottom-0 w-0.5 bg-slate-200"></span>' : ''}
            <span aria-hidden="true" class="absolute left-0 top-2.5 w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-extrabold ${dotCls}">${iconText}</span>
            <button type="button" data-lesson-id="${Shell.escapeHtml(lesson.id)}" ${status === 'locked' ? 'data-locked="true"' : ''} class="w-full text-left rounded-xl border p-3.5 transition-colors ${cardCls}">
              <div class="flex items-center justify-between gap-2 mb-1">
                <span class="text-xs font-extrabold ${status === 'locked' ? 'text-slate-400' : 'text-slate-900'}">${Shell.escapeHtml(lesson.title)}</span>
                ${badgeHtml}
              </div>
              ${lesson.objective ? `<p class="text-[11px] ${status === 'locked' ? 'text-slate-400' : 'text-slate-600'} line-clamp-2">${Shell.escapeHtml(lesson.objective)}</p>` : ''}
            </button>
          </div>
        `;
      }).join('');

      return `
        <div class="relative">
          <div class="flex flex-wrap items-center justify-between gap-2 px-4 py-3 rounded-xl bg-slate-900 text-white mb-3">
            <div>
              <div class="text-[10px] font-bold uppercase tracking-wider text-amber-300">Milestone ${mIdx + 1}</div>
              <h3 class="text-sm font-extrabold">${Shell.escapeHtml(mod.title)}</h3>
            </div>
            <span class="text-xs font-bold px-2.5 py-1 rounded-lg bg-white/15">${modDoneCount}/${lessons.length}</span>
          </div>
          <div class="ml-1">${nodesHtml}</div>
          ${mIdx < courseData.modules.length - 1 ? '<div class="flex justify-center py-2"><svg width="20" height="24" viewBox="0 0 20 24" aria-hidden="true"><line x1="10" y1="0" x2="10" y2="18" stroke="#94a3b8" stroke-width="2" stroke-dasharray="3 3"/><polygon points="5,17 15,17 10,24" fill="#64748b"/></svg></div>' : ''}
        </div>
      `;
    }).join('');
  }

  function renderVisualDiagramOrTable(visual) {
    if (!visual) return '';
    if (visual.type === 'table' && Array.isArray(visual.headers) && Array.isArray(visual.rows)) {
      return `
        <div class="bg-slate-50 border border-slate-200 rounded-xl p-4 overflow-x-auto">
          <div class="text-xs font-extrabold uppercase tracking-wider text-indigo-700 mb-2">${Shell.escapeHtml(visual.title || 'Quick Reference Table')}</div>
          <table class="w-full text-left text-xs sm:text-sm border-collapse">
            <thead>
              <tr class="border-b border-slate-300 text-slate-700">
                ${visual.headers.map((h) => `<th class="py-2 pr-3 font-bold">${Shell.escapeHtml(h)}</th>`).join('')}
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200">
              ${visual.rows.map((row) => `<tr>${row.map((cell, ci) => `<td class="py-2 pr-3 ${ci === 0 ? 'font-mono font-bold text-indigo-800' : 'text-slate-700'}">${Shell.escapeHtml(cell)}</td>`).join('')}</tr>`).join('')}
            </tbody>
          </table>
        </div>
      `;
    }
    if (visual.type === 'flow' && Array.isArray(visual.boxes)) {
      return `
        <div class="bg-slate-50 border border-slate-200 rounded-xl p-4">
          <div class="text-xs font-extrabold uppercase tracking-wider text-indigo-700 mb-3">${Shell.escapeHtml(visual.title || 'Visual Layout')}</div>
          <div class="flex flex-wrap items-center gap-2">
            ${visual.boxes.map((b, i) => `
              <div class="px-3 py-2 rounded-lg bg-white border border-indigo-200 text-xs font-bold text-slate-800">${Shell.escapeHtml(b)}</div>
              ${i < visual.boxes.length - 1 ? '<span class="text-indigo-500 font-bold" aria-hidden="true">→</span>' : ''}
            `).join('')}
          </div>
        </div>
      `;
    }
    return '';
  }

  function selectLesson(lessonId) {
    const flatLessons = getFlatLessons();
    const progMap = getProgressMap();
    const target = flatLessons.find((l) => l.id === lessonId);
    if (!target) return;

    if (!isLessonUnlocked(target, flatLessons, progMap)) {
      return Shell.showToast(`Anti-Cheat Lock: Complete Day ${Number(target.dayNumber) - 1} first to unlock Day ${target.dayNumber}.`, 'warning');
    }

    activeLesson = target;
    currentPracticeAnswers = {};

    const st = Shell.getState();
    st.lastLearningTarget = {
      courseId: activeCourseId,
      lessonId: target.id,
      url: `${courseData.routePath}?lesson=${encodeURIComponent(target.id)}`,
      label: `${courseData.title} — ${target.title}`,
    };
    Shell.saveState(st);

    const reader = document.getElementById('rm-lesson-reader');
    const isCompleted = Boolean(progMap[target.id] && progMap[target.id].completed);
    const quizList = Array.isArray(target.practiceQuiz) ? target.practiceQuiz : [];

    reader.innerHTML = `
      <div class="space-y-6">
        <div class="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <span class="inline-block px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold mb-2">${Shell.escapeHtml(target.moduleTitle || courseData.title)}</span>
            <h2 class="text-xl sm:text-2xl font-extrabold text-slate-900">${Shell.escapeHtml(target.title)}</h2>
            ${target.objective ? `<p class="text-xs sm:text-sm text-teal-700 font-semibold mt-1">Objective: ${Shell.escapeHtml(target.objective)}</p>` : ''}
          </div>
          <span class="px-3 py-1 rounded-full text-xs font-bold ${isCompleted ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}">
            ${isCompleted ? 'Completed ✓' : 'In Progress'}
          </span>
        </div>

        <!-- 1. Topic Introduction & Why Useful -->
        <div class="space-y-1.5">
          <h3 class="text-sm font-extrabold text-slate-900 uppercase tracking-wide">1. Topic Introduction (यह क्यों ज़रूरी है?)</h3>
          <p class="text-sm sm:text-base text-slate-700 leading-relaxed">${Shell.escapeHtml(target.intro)}</p>
        </div>

        <!-- 2. Simple Step-by-Step Instructions -->
        <div class="space-y-2">
          <h3 class="text-sm font-extrabold text-slate-900 uppercase tracking-wide">2. Step-by-Step Instructions (आसान स्टेप्स)</h3>
          <ol class="space-y-2 list-decimal pl-5 text-sm text-slate-700">
            ${(target.steps || []).map((step) => `<li>${Shell.escapeHtml(step)}</li>`).join('')}
          </ol>
        </div>

        <!-- 3. Sticky Real-Life Practical Example -->
        <div class="rounded-xl bg-amber-50 border border-amber-200 p-4 space-y-1.5">
          <h3 class="text-sm font-extrabold text-amber-900">3. Real-Life Practical Example (असली ज़िंदगी का उदाहरण)</h3>
          <p class="text-sm text-amber-950 leading-relaxed">${Shell.escapeHtml(target.example)}</p>
        </div>

        <!-- 4. Static Visual Diagram / Shortcut Table -->
        ${renderVisualDiagramOrTable(target.visual)}

        <!-- 5. Common Mistakes + Quick Revision -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div class="rounded-xl bg-rose-50/70 border border-rose-200 p-4 space-y-1.5">
            <h3 class="text-xs font-extrabold uppercase tracking-wider text-rose-800">Common Mistakes (इन गलतियों से बचें)</h3>
            <ul class="text-xs sm:text-sm text-rose-950 space-y-1 list-disc pl-4">
              ${(target.commonMistakes || []).map((m) => `<li>${Shell.escapeHtml(m)}</li>`).join('')}
            </ul>
          </div>
          <div class="rounded-xl bg-emerald-50/70 border border-emerald-200 p-4 space-y-1.5">
            <h3 class="text-xs font-extrabold uppercase tracking-wider text-emerald-800">Quick Revision (फटाफट दोहराएं)</h3>
            <ul class="text-xs sm:text-sm text-emerald-950 space-y-1 list-disc pl-4">
              ${(target.quickRevision || []).map((r) => `<li>${Shell.escapeHtml(r)}</li>`).join('')}
            </ul>
          </div>
        </div>

        <!-- 6. Practical Mini-Task + Short Practice Questions -->
        <div class="rounded-2xl border-2 border-indigo-100 bg-indigo-50/30 p-5 space-y-4">
          <h3 class="text-base font-extrabold text-slate-900">6. Practical Mini-Task &amp; Practice Check</h3>

          ${target.miniTask ? `
            <label class="flex items-start gap-3 p-3.5 rounded-xl bg-white border border-indigo-200 cursor-pointer">
              <input id="rm-practical-check" type="checkbox" ${isCompleted ? 'checked' : ''} class="mt-0.5 w-4 h-4 text-indigo-600 rounded border-slate-300" />
              <span class="text-xs sm:text-sm text-slate-800">
                <strong class="block text-indigo-800">Hands-On Mini-Task:</strong>
                ${Shell.escapeHtml(target.miniTask)}
              </span>
            </label>
          ` : ''}

          <div id="rm-practice-questions" class="space-y-4">
            ${quizList.map((q, qIdx) => `
              <div class="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5">
                <div class="font-bold text-sm text-slate-900">${qIdx + 1}. ${Shell.escapeHtml(q.prompt)}</div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  ${q.choices.map((opt, cIdx) => `
                    <label class="flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 hover:bg-indigo-50 cursor-pointer text-xs sm:text-sm">
                      <input type="radio" name="rm-pq-${qIdx}" value="${cIdx}" data-pq-idx="${qIdx}" class="text-indigo-600" />
                      <span>${Shell.escapeHtml(opt)}</span>
                    </label>
                  `).join('')}
                </div>
              </div>
            `).join('')}
          </div>

          <div id="rm-practice-feedback" class="hidden text-xs sm:text-sm font-semibold rounded-xl p-3"></div>

          <div class="flex flex-wrap items-center justify-between gap-3 pt-2">
            ${target.quizId ? `<a href="${Shell.resolveAssetUrl(`quiz/?quiz=${encodeURIComponent(target.quizId)}`)}" class="px-4 py-2.5 rounded-xl border border-indigo-300 bg-white text-indigo-700 hover:bg-indigo-50 text-xs sm:text-sm font-semibold">Launch Assessment Quiz →</a>` : '<span></span>'}
            <button id="rm-mark-complete-btn" type="button" class="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm">
              ${isCompleted ? 'Completed ✓ (Re-verify)' : 'Check Answers & Mark Lesson Complete'}
            </button>
          </div>
        </div>
      </div>
    `;

    reader.querySelectorAll('input[data-pq-idx]').forEach((radio) => {
      radio.addEventListener('change', (e) => {
        const qIdx = Number(e.target.getAttribute('data-pq-idx'));
        currentPracticeAnswers[qIdx] = Number(e.target.value);
      });
    });

    const completeBtn = document.getElementById('rm-mark-complete-btn');
    if (completeBtn) completeBtn.addEventListener('click', () => completeActiveLesson(flatLessons));

    renderRoadmap();
    reader.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function completeActiveLesson(flatLessons) {
    if (!activeLesson) return;
    const practicalEl = document.getElementById('rm-practical-check');
    if (practicalEl && !practicalEl.checked) {
      return Shell.showToast('Please complete and check the Hands-On Mini-Task box first.', 'warning');
    }

    const quizList = Array.isArray(activeLesson.practiceQuiz) ? activeLesson.practiceQuiz : [];
    let score = 0;
    for (let i = 0; i < quizList.length; i += 1) {
      if (currentPracticeAnswers[i] === undefined) {
        return Shell.showToast(`Please answer practice question #${i + 1} before completing.`, 'warning');
      }
      if (Number(currentPracticeAnswers[i]) === Number(quizList[i].correctIndex)) score += 1;
    }

    const total = quizList.length;
    const pct = total > 0 ? Math.round((score / total) * 100) : 100;
    const fb = document.getElementById('rm-practice-feedback');
    if (fb) {
      fb.classList.remove('hidden');
      if (total > 0 && pct < 60) {
        fb.className = 'text-xs sm:text-sm font-semibold rounded-xl p-3 bg-rose-50 border border-rose-200 text-rose-800';
        fb.textContent = `You scored ${score}/${total} (${pct}%). Score at least 60% in practice questions to mark this lesson complete.`;
        return;
      }
      fb.className = 'text-xs sm:text-sm font-semibold rounded-xl p-3 bg-emerald-50 border border-emerald-200 text-emerald-800';
      fb.textContent = `Great work! Practice score: ${score}/${total} (${pct}%). Progress saved!`;
    }

    const st = Shell.getState();
    st.enrollments = st.enrollments || {};
    st.enrollments[activeCourseId] = st.enrollments[activeCourseId] || { status: 'in_progress', enrolledAt: new Date().toISOString() };
    st.lessonProgress = st.lessonProgress || {};
    st.lessonProgress[activeCourseId] = st.lessonProgress[activeCourseId] || {};
    st.lessonProgress[activeCourseId][activeLesson.id] = {
      completed: true,
      completedAt: new Date().toISOString(),
      practicalConfirmed: true,
      practiceScore: score,
      practiceTotal: total,
      dayNumber: activeLesson.dayNumber || null,
    };
    Shell.saveState(st);

    if (Supa && st.studentSession && st.studentSession.accessToken) {
      const syncRes = await Supa.syncLessonCompletion({
        course_id: activeCourseId,
        lesson_id: activeLesson.id,
        day_number: activeLesson.dayNumber || null,
        practical_confirmed: true,
        practice_score: score,
        practice_total: total,
      }, st.settings);
      if (syncRes && !syncRes.synced && syncRes.error) {
        Shell.showToast(syncRes.error, 'warning');
      }
    }

    Shell.showToast(`"${activeLesson.shortTitle || activeLesson.title}" marked complete!`, 'success');
    renderRoadmap();

    const curIdx = flatLessons.findIndex((l) => l.id === activeLesson.id);
    if (curIdx >= 0 && curIdx < flatLessons.length - 1) {
      const nextLesson = flatLessons[curIdx + 1];
      const nextBtnWrap = document.getElementById('rm-next-lesson-hint');
      if (nextBtnWrap) nextBtnWrap.remove();
      const wrap = document.createElement('div');
      wrap.id = 'rm-next-lesson-hint';
      wrap.className = 'mt-4 flex justify-end';
      wrap.innerHTML = `<button type="button" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold">Next Lesson: ${Shell.escapeHtml(nextLesson.shortTitle || nextLesson.title)} →</button>`;
      wrap.querySelector('button').addEventListener('click', () => selectLesson(nextLesson.id));
      document.getElementById('rm-lesson-reader').appendChild(wrap);
    }
  }

  async function claimCourseCertificate() {
    const st = Shell.getState();
    if (!st.studentSession || !st.studentSession.name) {
      Shell.showToast('Please log in or register as a student first to claim your official certificate.', 'warning');
      window.location.href = Shell.resolveAssetUrl(`auth/?next=${encodeURIComponent(courseData.routePath)}`);
      return;
    }

    const elig = Core.checkCertificateEligibility(activeCourseId, st.lessonProgress, st.attempts, st.studentSession);
    if (!elig.eligible) return Shell.showToast(elig.reason, 'warning');

    let cert = null;
    if (Supa && st.studentSession.accessToken) {
      const res = await Supa.issueCertificate(activeCourseId, st.settings);
      if (res && res.ok && res.certificate) cert = res.certificate;
      else if (res && res.error) return Shell.showToast(res.error, 'error');
    }

    if (!cert) {
      const existing = (st.certificates || []).find((c) => c.course_id === activeCourseId && c.student_name === (st.studentSession.fullName || st.studentSession.name));
      if (existing) cert = existing;
      else {
        const seq = String((st.certificates || []).length + 101).padStart(6, '0');
        cert = {
          certificate_number: `QS-${new Date().getFullYear()}-${seq}`,
          user_id: st.studentSession.id || null,
          student_name: st.studentSession.fullName || st.studentSession.name,
          course_id: activeCourseId,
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
    if (window.QuizSthalCertificate) window.QuizSthalCertificate.openCertificatePreview(cert);
  }

  async function initRoadmapPage() {
    const rootEl = document.getElementById('rm-course-root');
    if (!rootEl) return;
    const dataFile = rootEl.getAttribute('data-course-json');
    activeCourseId = rootEl.getAttribute('data-course-id');
    if (!dataFile || !activeCourseId) return;

    await Shell.syncStudentCloudProgress();

    try {
      courseData = await Shell.fetchJson(dataFile);
    } catch {
      document.getElementById('rm-lesson-reader').innerHTML = '<p class="text-rose-600 font-semibold">Failed to load course curriculum. Please reload the page.</p>';
      return;
    }

    document.getElementById('rm-roadmap-tree').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-lesson-id]');
      if (btn) selectLesson(btn.getAttribute('data-lesson-id'));
    });

    const params = new URLSearchParams(window.location.search);
    const reqLesson = params.get('lesson');
    const flat = getFlatLessons();
    const progMap = getProgressMap();
    const initialLesson = (reqLesson && flat.find((l) => l.id === reqLesson)) || findResumeLesson(flat, progMap);
    renderRoadmap();
    if (initialLesson) selectLesson(initialLesson.id);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initRoadmapPage);
  else initRoadmapPage();
}());
