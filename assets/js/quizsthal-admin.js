(function () {
  'use strict';

  const Core = window.QuizSthalCore;
  const Supa = window.QuizSthalSupabase;
  const Shell = window.QuizSthalShell;

  let activeTab = 'overview';
  let adminStudents = [];
  let adminCertificates = [];
  let adminCourses = [];
  let studioCourseId = '';
  let studioModuleIdx = 0;
  let studioLessonIdx = -1;
  let selectedQuizBankId = 'it';

  const BASELINE_COURSES = [
    { id: 'computer-basics', slug: 'computer-basics', title: 'Computer Basics: Zero to Hero', category: 'Learning Path', total_modules: 7, total_lessons: 18, pass_percent: 60, duration_label: '7-Module Foundation Course', is_published: true, jsonPath: 'assets/data/courses/computer-basics.json', routePath: 'learn/computer-basics/', final_quiz_id: 'cb-final', template_type: 'computer_basics' },
    { id: '30-days-challenge', slug: '30-days-challenge', title: '30 Days Computer Challenge', category: 'Flagship Track', total_modules: 4, total_lessons: 30, pass_percent: 60, duration_label: '30 Days Structured Track', is_published: true, jsonPath: 'assets/data/courses/challenge-30.json', routePath: 'learn/30-days-challenge/', final_quiz_id: 'challenge-30-final', template_type: 'challenge_30' },
    { id: 'ms-office', slug: 'ms-office', title: 'Complete MS Office Course', category: 'Office Suite', total_modules: 3, total_lessons: 24, pass_percent: 60, duration_label: 'Comprehensive Office Track', is_published: true, jsonPath: 'assets/data/courses/ms-office.json', routePath: 'learn/ms-office/', final_quiz_id: 'ms-office-final', template_type: 'ms_office' },
    { id: 'other-courses', slug: 'other-courses', title: 'Other Existing Skill Tracks (IT, Soft Skills, Tailoring, Typing)', category: 'Skill Tracks', total_modules: 5, total_lessons: 5, pass_percent: 40, duration_label: 'Skill Tracks', is_published: true, jsonPath: 'assets/data/courses/other-tracks.json', routePath: 'learn/other-courses/', final_quiz_id: '', template_type: 'course_assessment' },
  ];

  function getMergedCourses() {
    const map = new Map();
    BASELINE_COURSES.forEach((c) => map.set(c.id, JSON.parse(JSON.stringify(c))));
    (adminCourses || []).forEach((c) => {
      if (!c || !c.id) return;
      const base = map.get(c.id) || {};
      map.set(c.id, { ...base, ...c });
    });
    return Array.from(map.values());
  }

  function switchAdminTab(tab) {
    activeTab = tab;
    ['overview', 'students', 'quizzes', 'courses', 'certificates', 'settings'].forEach((t) => {
      const el = document.getElementById(`admin-tab-${t}`);
      if (el) el.classList.toggle('hidden', t !== tab);
    });
    document.querySelectorAll('.admin-tab-btn').forEach((btn) => {
      const active = btn.getAttribute('data-admin-tab') === tab;
      btn.className = active
        ? 'admin-tab-btn px-4 py-2 rounded-xl text-sm font-semibold bg-indigo-600 text-white'
        : 'admin-tab-btn px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100';
    });

    if (tab === 'overview') renderOverview();
    if (tab === 'students') renderStudents();
    if (tab === 'quizzes') renderQuizzesTab();
    if (tab === 'courses') renderCoursesTab();
    if (tab === 'certificates') renderCertificatesTab();
    if (tab === 'settings') populateSettingsForm();
  }

  async function refreshAllAdminData(silent) {
    const st = Shell.getState();
    const cfg = Supa ? Supa.resolveConfig(st.settings) : { configured: false };
    if (cfg.configured && Supa && Supa.loadAdminSession()) {
      const [stuRes, attRes, certRes, bankRes, courseRes] = await Promise.all([
        Supa.fetchAdminStudents(st.settings),
        Supa.fetchAdminAttempts(st.settings),
        Supa.fetchAdminCertificates(st.settings),
        Supa.fetchCloudBanksAndSettings(st.settings),
        Supa.fetchAdminCourses(st.settings),
      ]);

      if (courseRes && courseRes.ok) {
        adminCourses = courseRes.rows;
      }

      if (stuRes.ok) {
        adminStudents = stuRes.rows;
        const map = new Map();
        (st.students || []).forEach((s) => map.set(s.email || s.id, s));
        stuRes.rows.forEach((s) => map.set(s.email || s.id, s));
        st.students = Array.from(map.values());
      }
      if (attRes.ok) {
        const byId = new Map();
        (st.attempts || []).forEach((a) => byId.set(a.id, a));
        attRes.rows.forEach((r, idx) => {
          const norm = Core.normalizeAttempt({ ...r, syncedToCloud: true }, idx);
          if (norm) byId.set(norm.id, norm);
        });
        st.attempts = Array.from(byId.values()).sort((a, b) => (Date.parse(b.submittedIso || '') || 0) - (Date.parse(a.submittedIso || '') || 0));
      }
      if (certRes.ok) {
        adminCertificates = certRes.rows;
        const cmap = new Map();
        (st.certificates || []).forEach((c) => cmap.set(c.certificate_number, c));
        certRes.rows.forEach((c) => cmap.set(c.certificate_number, c));
        st.certificates = Array.from(cmap.values());
      }
      if (bankRes.ok) {
        const merged = Core.applyCloudSyncPayload(st, bankRes);
        if (merged.changed) Shell.saveState(merged.state);
      } else {
        Shell.saveState(st);
      }
    }

    const latest = Shell.getState();
    if (adminStudents.length === 0) adminStudents = latest.students || [];
    if (adminCertificates.length === 0) adminCertificates = latest.certificates || [];

    renderOverview();
    renderStudents();
    renderCoursesTab();
    renderCertificatesTab();
    if (!silent) Shell.showToast('Synced latest backend records.', 'success');
  }

  function renderOverview() {
    const st = Shell.getState();
    const students = adminStudents.length > 0 ? adminStudents : (st.students || []);
    const activeStudents = students.filter((s) => s.account_status !== 'suspended').length;
    const quizzes = st.quizzes || Core.DEFAULT_QUIZZES;
    const attempts = st.attempts || [];
    const certs = adminCertificates.length > 0 ? adminCertificates : (st.certificates || []);
    const completedCourses = Object.values(st.enrollments || {}).filter((e) => e && e.status === 'completed').length + certs.length;

    document.getElementById('adm-stat-total-students').textContent = String(students.length);
    document.getElementById('adm-stat-active-students').textContent = String(activeStudents);
    document.getElementById('adm-stat-total-quizzes').textContent = String(quizzes.length);
    document.getElementById('adm-stat-total-courses').textContent = String(getMergedCourses().length);
    document.getElementById('adm-stat-total-attempts').textContent = String(attempts.length);
    document.getElementById('adm-stat-course-completions').textContent = String(completedCourses);
    document.getElementById('adm-stat-certs-issued').textContent = String(certs.length);

    const recentBody = document.getElementById('adm-overview-recent-attempts');
    if (attempts.length === 0) {
      recentBody.innerHTML = '<p class="text-sm text-slate-500 py-4 text-center">No quiz attempts yet.</p>';
    } else {
      recentBody.innerHTML = attempts.slice(0, 6).map((a) => `
        <div class="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs">
          <div>
            <div class="font-bold text-slate-900">${Shell.escapeHtml(a.studentName)}</div>
            <div class="text-slate-500">${Shell.escapeHtml(a.course)} • ${Shell.escapeHtml(a.submittedAt)}</div>
          </div>
          <div class="text-right font-bold">
            <div>${a.score}/${a.total} (${a.percentage}%)</div>
            <span class="${a.passed ? 'text-emerald-600' : 'text-rose-600'}">${a.passed ? 'PASS' : 'FAIL'}</span>
          </div>
        </div>
      `).join('');
    }
  }

  function renderStudents() {
    const st = Shell.getState();
    const list = adminStudents.length > 0 ? adminStudents : (st.students || []);
    const search = (document.getElementById('adm-student-search').value || '').trim().toLowerCase();
    const statusFilter = document.getElementById('adm-student-status-filter').value || 'all';

    const filtered = list.filter((s) => {
      if (statusFilter !== 'all' && (s.account_status || 'active') !== statusFilter) return false;
      if (!search) return true;
      return String(s.full_name || '').toLowerCase().includes(search) ||
        String(s.email || '').toLowerCase().includes(search) ||
        String(s.mobile_number || '').includes(search);
    });

    const tbody = document.getElementById('adm-students-tbody');
    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="py-8 text-center text-sm text-slate-500">No registered students match your filter.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered.map((s) => {
      const isSuspended = s.account_status === 'suspended';
      const studentAttempts = (st.attempts || []).filter((a) =>
        (s.id && a.userId === s.id) || (s.mobile_number && a.phone === s.mobile_number)
      ).length;
      return `
        <tr class="hover:bg-slate-50">
          <td class="py-3 px-4 font-semibold text-slate-900">${Shell.escapeHtml(s.full_name)}</td>
          <td class="py-3 px-4 text-xs text-slate-600">${Shell.escapeHtml(s.email)}</td>
          <td class="py-3 px-4 text-xs font-mono text-slate-700">${Shell.escapeHtml(s.mobile_number || '—')}</td>
          <td class="py-3 px-4 text-xs font-bold text-indigo-700">${studentAttempts}</td>
          <td class="py-3 px-4"><span class="px-2 py-0.5 rounded-full text-xs font-bold ${isSuspended ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}">${isSuspended ? 'Suspended' : 'Active'}</span></td>
          <td class="py-3 px-4 text-right whitespace-nowrap">
            <button type="button" data-inspect-student="${Shell.escapeHtml(s.id)}" class="px-2.5 py-1 rounded-lg border border-indigo-200 text-indigo-700 hover:bg-indigo-50 text-xs font-semibold mr-1">Inspect</button>
            <button type="button" data-toggle-student="${Shell.escapeHtml(s.id)}" data-next-status="${isSuspended ? 'active' : 'suspended'}" class="px-2.5 py-1 rounded-lg border ${isSuspended ? 'border-emerald-200 text-emerald-700' : 'border-rose-200 text-rose-600'} text-xs font-semibold">
              ${isSuspended ? 'Activate' : 'Suspend'}
            </button>
          </td>
        </tr>
      `;
    }).join('');
  }

  function inspectStudent(studentId) {
    const st = Shell.getState();
    const list = adminStudents.length > 0 ? adminStudents : (st.students || []);
    const stu = list.find((s) => s.id === studentId);
    if (!stu) return;

    const attempts = (st.attempts || []).filter((a) => (stu.id && a.userId === stu.id) || (stu.mobile_number && a.phone === stu.mobile_number));
    const certs = (adminCertificates.length > 0 ? adminCertificates : (st.certificates || [])).filter((c) => (stu.id && c.user_id === stu.id) || c.student_name === stu.full_name);

    const modal = document.getElementById('adm-student-modal');
    document.getElementById('adm-stu-modal-title').textContent = stu.full_name;
    document.getElementById('adm-stu-modal-meta').textContent = `${stu.email} • Mobile: ${stu.mobile_number || 'N/A'} • Joined ${Shell.formatDateIN(stu.created_at)}`;
    document.getElementById('adm-stu-modal-body').innerHTML = `
      <div class="space-y-4">
        <div>
          <h4 class="text-xs font-bold uppercase text-slate-500 mb-2">Quiz History (${attempts.length})</h4>
          ${attempts.length === 0 ? '<p class="text-xs text-slate-500">No quiz attempts recorded.</p>' : attempts.map((a) => `
            <div class="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs flex justify-between mb-1.5">
              <span><strong>${Shell.escapeHtml(a.course)}</strong> (${Shell.escapeHtml(a.submittedAt)})</span>
              <span class="font-bold ${a.passed ? 'text-emerald-600' : 'text-rose-600'}">${a.score}/${a.total} (${a.percentage}%)</span>
            </div>
          `).join('')}
        </div>
        <div>
          <h4 class="text-xs font-bold uppercase text-slate-500 mb-2">Issued Certificates (${certs.length})</h4>
          ${certs.length === 0 ? '<p class="text-xs text-slate-500">No certificates issued yet.</p>' : certs.map((c) => `
            <div class="p-2.5 rounded-lg bg-indigo-50/50 border border-indigo-200 text-xs flex justify-between mb-1.5">
              <span><strong>${Shell.escapeHtml(c.certificate_number)}</strong> — ${Shell.escapeHtml(c.course_title)}</span>
              <span class="font-bold">${Shell.escapeHtml(c.status)}</span>
            </div>
          `).join('')}
        </div>
      </div>
    `;
    modal.classList.remove('hidden');
  }

  function renderQuizzesTab() {
    const st = Shell.getState();
    const quizzes = st.quizzes || Core.DEFAULT_QUIZZES;
    const selector = document.getElementById('adm-bank-selector');
    selector.innerHTML = quizzes.map((q) => `<option value="${Shell.escapeHtml(q.id)}">${Shell.escapeHtml(q.title)} (${q.id})</option>`).join('');
    selector.value = selectedQuizBankId;

    const quizCards = document.getElementById('adm-quizzes-list');
    quizCards.innerHTML = quizzes.map((q) => {
      const bankCount = (st.courseBanks && st.courseBanks[q.id] && st.courseBanks[q.id].length) || q.questionLimit || 0;
      return `
        <div class="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div class="flex items-center gap-2">
              <span class="font-bold text-sm text-slate-900">${Shell.escapeHtml(q.title)}</span>
              <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${q.isPublished !== false ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}">${q.isPublished !== false ? 'Published' : 'Draft'}</span>
            </div>
            <div class="text-xs text-slate-500 mt-0.5">${Shell.escapeHtml(q.category)} • ${q.durationMinutes} min • Pass ${q.passPercent}% • ${bankCount} Qs</div>
          </div>
          <div class="flex items-center gap-2">
            <button type="button" data-open-bank="${Shell.escapeHtml(q.id)}" class="px-3 py-1.5 rounded-lg border border-indigo-200 text-indigo-700 text-xs font-semibold">Manage Qs</button>
            <button type="button" data-toggle-pub="${Shell.escapeHtml(q.id)}" class="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold">${q.isPublished !== false ? 'Unpublish' : 'Publish'}</button>
          </div>
        </div>
      `;
    }).join('');

    renderBankQuestions();
  }

  function renderBankQuestions() {
    const st = Shell.getState();
    const list = (st.courseBanks && st.courseBanks[selectedQuizBankId]) || [];
    const search = (document.getElementById('adm-q-search').value || '').trim().toLowerCase();
    const filtered = list.filter((q) => !search || q.prompt.toLowerCase().includes(search) || (q.topic && q.topic.toLowerCase().includes(search)));
    const wrap = document.getElementById('adm-questions-list');

    if (filtered.length === 0) {
      wrap.innerHTML = '<div class="p-6 text-center text-sm text-slate-500 bg-white rounded-xl border border-slate-200">No questions stored locally in this bank yet. Import JSON or Add Question.</div>';
      return;
    }

    const letters = ['A', 'B', 'C', 'D'];
    wrap.innerHTML = filtered.slice(0, 40).map((q, idx) => `
      <div class="bg-white rounded-xl border border-slate-200 p-4">
        <div class="flex items-start justify-between gap-2 mb-2">
          <div>
            <span class="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-bold">${Shell.escapeHtml(q.topic || 'General')}</span>
            <div class="font-bold text-sm text-slate-900 mt-1">${idx + 1}. ${Shell.escapeHtml(q.prompt)}</div>
          </div>
          <button type="button" data-del-q="${Shell.escapeHtml(q.id)}" class="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 text-xs font-semibold shrink-0">Delete</button>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
          ${q.choices.map((c, i) => `<div class="px-2.5 py-1.5 rounded border ${i === q.correctIndex ? 'border-emerald-300 bg-emerald-50 font-semibold text-emerald-900' : 'border-slate-100 bg-slate-50'}">${letters[i]}. ${Shell.escapeHtml(c)}</div>`).join('')}
        </div>
      </div>
    `).join('');
  }

  function getCourseRecord(courseId) {
    return getMergedCourses().find((c) => c.id === courseId) || null;
  }

  function ensureLocalCourseEntry(courseObj) {
    const idx = adminCourses.findIndex((c) => c.id === courseObj.id);
    if (idx >= 0) adminCourses[idx] = courseObj;
    else adminCourses.push(courseObj);
  }

  function recomputeCourseCounts(courseObj) {
    const mods = courseObj.curriculum && Array.isArray(courseObj.curriculum.modules) ? courseObj.curriculum.modules : [];
    const lessonsCount = mods.reduce((sum, m) => sum + ((m.lessons || []).filter((l) => l && l.isPublished !== false).length), 0);
    const allCount = mods.reduce((sum, m) => sum + ((m.lessons || []).length), 0);
    const videosCount = mods.reduce((sum, m) => sum + ((m.lessons || []).filter((l) => Core.extractYouTubeVideoId(l.youtubeVideoId || l.youtubeUrl)).length), 0);
    courseObj.total_modules = mods.length || Number(courseObj.total_modules || 1);
    courseObj.total_lessons = lessonsCount || allCount || Number(courseObj.total_lessons || 1);
    courseObj.video_count = videosCount;
    return courseObj;
  }

  async function saveCourseToCloud(courseObj) {
    recomputeCourseCounts(courseObj);
    ensureLocalCourseEntry(courseObj);
    renderCoursesTab();
    renderOverview();
    if (!Supa) return { synced: false };
    const st = Shell.getState();
    const cur = courseObj.curriculum && typeof courseObj.curriculum === 'object' ? courseObj.curriculum : {};
    return Supa.upsertAdminCourse({
      id: courseObj.id,
      slug: courseObj.slug || courseObj.id,
      title: courseObj.title,
      subtitle: courseObj.subtitle || '',
      category: courseObj.category || 'Computer Course',
      totalModules: courseObj.total_modules,
      totalLessons: courseObj.total_lessons,
      durationLabel: courseObj.duration_label || 'Self-paced',
      passPercent: courseObj.pass_percent || 60,
      isPublished: Boolean(courseObj.is_published),
      sortOrder: courseObj.sort_order ?? 10,
      curriculum: {
        ...cur,
        finalQuizId: courseObj.final_quiz_id || cur.finalQuizId || '',
        templateType: courseObj.template_type || cur.templateType || 'course_assessment',
        badgeLabel: courseObj.badge_label || cur.badgeLabel || '',
      },
    }, st.settings);
  }

  function populateCourseForm(c) {
    if (!c) return;
    const cur = c.curriculum && typeof c.curriculum === 'object' ? c.curriculum : {};
    document.getElementById('adm-c-id').value = c.id || '';
    document.getElementById('adm-c-title').value = c.title || '';
    document.getElementById('adm-c-badge').value = cur.badgeLabel || c.badge_label || '';
    document.getElementById('adm-c-subtitle').value = c.subtitle || '';
    document.getElementById('adm-c-cat').value = c.category || 'Computer Course';
    document.getElementById('adm-c-dur').value = c.duration_label || 'Self-paced';
    document.getElementById('adm-c-pass').value = String(c.pass_percent || 60);
    document.getElementById('adm-c-quiz').value = c.final_quiz_id || cur.finalQuizId || '';
    document.getElementById('adm-c-pub').checked = Boolean(c.is_published);
    document.getElementById('adm-c-html').checked = Boolean(cur.enableHtmlSandbox);
  }

  function updateAdminYtStatusAndPreview(loadEmbed) {
    const urlInput = document.getElementById('adm-l-yt-url');
    const thumbInput = document.getElementById('adm-l-yt-thumb');
    const statusEl = document.getElementById('adm-l-yt-status');
    const thumbImg = document.getElementById('adm-l-yt-thumb-preview');
    const box = document.getElementById('adm-l-yt-preview-box');
    if (!urlInput || !statusEl) return '';

    const raw = urlInput.value.trim();
    const vid = Core.extractYouTubeVideoId(raw);
    if (!raw) {
      statusEl.textContent = 'No video linked';
      statusEl.className = 'text-[11px] font-bold text-slate-500';
      thumbImg.classList.add('hidden');
      box.classList.add('hidden');
      box.innerHTML = '';
      return '';
    }
    if (!vid) {
      statusEl.textContent = 'Invalid YouTube URL / Video ID';
      statusEl.className = 'text-[11px] font-bold text-rose-600';
      thumbImg.classList.add('hidden');
      box.classList.add('hidden');
      box.innerHTML = '';
      return '';
    }
    statusEl.textContent = `Valid Video ID: ${vid}`;
    statusEl.className = 'text-[11px] font-bold text-emerald-700';
    const thumbUrl = Core.buildYouTubeThumbnailUrl(vid, thumbInput ? thumbInput.value : '');
    if (thumbUrl) {
      thumbImg.src = thumbUrl;
      thumbImg.classList.remove('hidden');
    }
    if (loadEmbed) {
      const embedUrl = Core.buildYouTubeEmbedUrl(vid);
      box.innerHTML = `<iframe src="${Shell.escapeHtml(embedUrl)}" title="Admin YouTube Preview" class="w-full h-full border-0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>`;
      box.classList.remove('hidden');
    }
    return vid;
  }

  function loadLessonIntoEditor(lessonIdx) {
    const course = getCourseRecord(studioCourseId);
    const mods = (course && course.curriculum && course.curriculum.modules) || [];
    const mod = mods[studioModuleIdx];
    const lessons = (mod && mod.lessons) || [];
    studioLessonIdx = lessonIdx;
    const lesson = lessonIdx >= 0 && lessons[lessonIdx] ? lessons[lessonIdx] : null;

    document.getElementById('adm-l-pub').checked = lesson ? lesson.isPublished !== false : false;
    document.getElementById('adm-l-title').value = lesson ? (lesson.title || '') : '';
    document.getElementById('adm-l-short').value = lesson ? (lesson.shortTitle || '') : '';
    document.getElementById('adm-l-id').value = lesson ? (lesson.id || '') : `${studioCourseId}-m${studioModuleIdx + 1}-l${lessons.length + 1}`;
    document.getElementById('adm-l-day').value = lesson && lesson.dayNumber ? String(lesson.dayNumber) : '';
    document.getElementById('adm-l-quiz-id').value = lesson ? (lesson.quizId || '') : '';
    document.getElementById('adm-l-yt-url').value = lesson ? (lesson.youtubeUrl || lesson.youtubeVideoId || '') : '';
    document.getElementById('adm-l-yt-dur').value = lesson ? (lesson.videoDuration || '') : '';
    document.getElementById('adm-l-yt-title').value = lesson ? (lesson.videoTitle || '') : '';
    document.getElementById('adm-l-yt-thumb').value = lesson ? (lesson.thumbnailUrl || '') : '';
    document.getElementById('adm-l-yt-desc').value = lesson ? (lesson.videoDescription || '') : '';
    document.getElementById('adm-l-yt-pub').checked = lesson ? lesson.videoPublished !== false : true;
    document.getElementById('adm-l-obj').value = lesson ? (lesson.objective || '') : '';
    document.getElementById('adm-l-intro').value = lesson ? (lesson.intro || lesson.theory || '') : '';
    document.getElementById('adm-l-steps').value = lesson && Array.isArray(lesson.steps) ? lesson.steps.join('\n') : '';
    const pts = lesson && Array.isArray(lesson.importantPoints) && lesson.importantPoints.length ? lesson.importantPoints : (lesson && lesson.quickRevision ? lesson.quickRevision : []);
    document.getElementById('adm-l-points').value = Array.isArray(pts) ? pts.join('\n') : '';
    document.getElementById('adm-l-example').value = lesson ? (lesson.example || '') : '';
    document.getElementById('adm-l-task').value = lesson ? (lesson.miniTask || '') : '';
    document.getElementById('adm-l-notes-url').value = lesson ? (lesson.notesUrl || '') : '';
    document.getElementById('adm-l-practice-url').value = lesson ? (lesson.practiceFileUrl || '') : '';
    document.getElementById('adm-l-html').checked = Boolean(lesson && lesson.hasHtmlSandbox);
    document.getElementById('adm-l-starter-html').value = lesson ? (lesson.starterHtml || '') : '';
    document.getElementById('adm-l-pquiz-json').value = lesson && Array.isArray(lesson.practiceQuiz) && lesson.practiceQuiz.length ? JSON.stringify(lesson.practiceQuiz, null, 2) : '';
    document.getElementById('adm-l-yt-preview-box').classList.add('hidden');
    document.getElementById('adm-l-yt-preview-box').innerHTML = '';
    updateAdminYtStatusAndPreview(false);
    renderStudioLessons();
  }

  function renderStudioModules() {
    const course = getCourseRecord(studioCourseId);
    const wrap = document.getElementById('adm-modules-list');
    if (!course || !wrap) return;
    const mods = (course.curriculum && course.curriculum.modules) || [];
    if (mods.length === 0) {
      wrap.innerHTML = '<p class="text-xs text-slate-500">No modules yet. Add a module above.</p>';
      return;
    }
    wrap.innerHTML = mods.map((m, idx) => `
      <div class="flex items-center justify-between gap-1.5 p-2 rounded-lg border ${idx === studioModuleIdx ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 bg-white'}">
        <button type="button" data-select-mod="${idx}" class="text-left text-xs font-bold text-slate-800 flex-1 truncate">${idx + 1}. ${Shell.escapeHtml(m.title)} (${(m.lessons || []).length})</button>
        <button type="button" data-move-mod="${idx}:-1" aria-label="Move module up" class="px-1.5 py-0.5 text-[11px] border rounded">↑</button>
        <button type="button" data-move-mod="${idx}:1" aria-label="Move module down" class="px-1.5 py-0.5 text-[11px] border rounded">↓</button>
        <button type="button" data-del-mod="${idx}" aria-label="Delete module" class="px-1.5 py-0.5 text-[11px] text-rose-600 border border-rose-200 rounded">×</button>
      </div>
    `).join('');
  }

  function renderStudioLessons() {
    const course = getCourseRecord(studioCourseId);
    const wrap = document.getElementById('adm-lessons-list');
    if (!course || !wrap) return;
    const mods = (course.curriculum && course.curriculum.modules) || [];
    const mod = mods[studioModuleIdx];
    const lessons = (mod && mod.lessons) || [];
    if (!mod || lessons.length === 0) {
      wrap.innerHTML = '<p class="text-xs text-slate-500">No lessons in this module yet. Click "+ New Lesson".</p>';
      return;
    }
    wrap.innerHTML = lessons.map((l, idx) => {
      const hasVid = Boolean(Core.extractYouTubeVideoId(l.youtubeVideoId || l.youtubeUrl));
      const isPub = l.isPublished !== false;
      return `
        <div class="flex items-center justify-between gap-1.5 p-2 rounded-lg border ${idx === studioLessonIdx ? 'border-teal-500 bg-teal-50' : 'border-slate-200 bg-white'}">
          <button type="button" data-select-lesson="${idx}" class="text-left text-xs font-semibold text-slate-800 flex-1 truncate">
            ${idx + 1}. ${Shell.escapeHtml(l.shortTitle || l.title)} ${hasVid ? '▶' : ''}
            <span class="ml-1 text-[10px] ${isPub ? 'text-emerald-700' : 'text-amber-700'}">${isPub ? '•Live' : '•Draft'}</span>
          </button>
          <button type="button" data-move-lesson="${idx}:-1" aria-label="Move lesson up" class="px-1.5 py-0.5 text-[11px] border rounded">↑</button>
          <button type="button" data-move-lesson="${idx}:1" aria-label="Move lesson down" class="px-1.5 py-0.5 text-[11px] border rounded">↓</button>
        </div>
      `;
    }).join('');
  }

  async function openCourseStudio(courseId) {
    let course = getCourseRecord(courseId);
    if (!course) return;
    course.curriculum = course.curriculum && typeof course.curriculum === 'object' ? course.curriculum : {};
    if ((!Array.isArray(course.curriculum.modules) || course.curriculum.modules.length === 0) && course.jsonPath) {
      try {
        const json = await Shell.fetchJson(course.jsonPath);
        course.curriculum.modules = Array.isArray(json.modules) ? json.modules : [];
        course.final_quiz_id = course.final_quiz_id || json.finalQuizId || '';
      } catch {}
    }
    if (Supa) {
      const vids = await Supa.fetchCourseVideos(course.id, true, Shell.getState().settings);
      const vidMap = new Map((vids.rows || []).map((v) => [v.lesson_id, v]));
      (course.curriculum.modules || []).forEach((m) => {
        (m.lessons || []).forEach((l) => {
          const v = vidMap.get(l.id);
          if (v) {
            l.youtubeUrl = v.youtube_url || l.youtubeUrl || '';
            l.youtubeVideoId = v.youtube_video_id || l.youtubeVideoId || '';
            l.videoTitle = v.video_title || l.videoTitle || '';
            l.thumbnailUrl = v.thumbnail_url || l.thumbnailUrl || '';
            l.videoDuration = v.duration_label || l.videoDuration || '';
            l.videoDescription = v.description || l.videoDescription || '';
            l.videoPublished = v.is_published !== false;
          }
        });
      });
    }
    ensureLocalCourseEntry(course);
    studioCourseId = course.id;
    studioModuleIdx = 0;
    document.getElementById('adm-studio-course-title').textContent = `${course.title} (${course.id})`;
    document.getElementById('adm-course-studio').classList.remove('hidden');
    renderStudioModules();
    const firstLessons = (course.curriculum.modules && course.curriculum.modules[0] && course.curriculum.modules[0].lessons) || [];
    loadLessonIntoEditor(firstLessons.length > 0 ? 0 : -1);
    document.getElementById('adm-course-studio').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function renderCoursesTab() {
    const courses = getMergedCourses();
    const wrap = document.getElementById('adm-courses-list');
    wrap.innerHTML = courses.map((c) => {
      const isPub = c.is_published !== false;
      const cur = c.curriculum && typeof c.curriculum === 'object' ? c.curriculum : {};
      const mods = Array.isArray(cur.modules) ? cur.modules : [];
      const modCount = mods.length || c.total_modules || 1;
      const lessonCount = mods.reduce((s, m) => s + ((m.lessons || []).length), 0) || c.total_lessons || 0;
      const vidCount = mods.reduce((s, m) => s + ((m.lessons || []).filter((l) => Core.extractYouTubeVideoId(l.youtubeVideoId || l.youtubeUrl)).length), 0) || c.video_count || 0;
      const viewHref = Shell.resolveAssetUrl(c.routePath || `learn/course/?course=${encodeURIComponent(c.slug || c.id)}`);

      return `
        <div class="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div class="flex flex-wrap items-center gap-2">
              <h4 class="font-bold text-sm text-slate-900">${Shell.escapeHtml(c.title)}</h4>
              <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${isPub ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}">${isPub ? 'Published' : 'Draft'}</span>
            </div>
            <p class="text-xs text-slate-500 mt-0.5">${modCount} Modules • ${lessonCount} Lessons • ${vidCount} YouTube Videos • Pass Rule: ${c.pass_percent || 60}%</p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" data-edit-course-meta="${Shell.escapeHtml(c.id)}" class="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold">Edit Meta</button>
            <button type="button" data-open-studio="${Shell.escapeHtml(c.id)}" class="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold">Manage Modules &amp; Videos</button>
            <button type="button" data-toggle-course-pub="${Shell.escapeHtml(c.id)}" class="px-3 py-1.5 rounded-lg border border-indigo-200 text-indigo-700 text-xs font-semibold">${isPub ? 'Unpublish' : 'Publish'}</button>
            <a href="${viewHref}" target="_blank" rel="noopener" class="px-3 py-1.5 rounded-lg border border-teal-200 text-teal-700 text-xs font-semibold">Open ↗</a>
          </div>
        </div>
      `;
    }).join('');
  }

  function renderCertificatesTab() {
    const st = Shell.getState();
    const list = adminCertificates.length > 0 ? adminCertificates : (st.certificates || []);
    const q = (document.getElementById('adm-cert-search').value || '').trim().toLowerCase();
    const filtered = list.filter((c) => !q ||
      String(c.certificate_number || '').toLowerCase().includes(q) ||
      String(c.student_name || '').toLowerCase().includes(q) ||
      String(c.course_title || '').toLowerCase().includes(q)
    );

    const tbody = document.getElementById('adm-certs-tbody');
    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="py-8 text-center text-sm text-slate-500">No issued certificates found.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered.map((c) => {
      const revoked = c.status === 'revoked';
      return `
        <tr class="hover:bg-slate-50">
          <td class="py-3 px-4 font-mono text-xs font-bold text-indigo-700">${Shell.escapeHtml(c.certificate_number)}</td>
          <td class="py-3 px-4 font-semibold text-slate-900">${Shell.escapeHtml(c.student_name)}</td>
          <td class="py-3 px-4 text-xs text-slate-700">${Shell.escapeHtml(c.course_title)}</td>
          <td class="py-3 px-4 text-xs font-bold">${c.score}/${c.total} (${c.percentage}%)</td>
          <td class="py-3 px-4"><span class="px-2 py-0.5 rounded-full text-xs font-bold ${revoked ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}">${revoked ? 'Revoked' : 'Valid'}</span></td>
          <td class="py-3 px-4 text-right whitespace-nowrap">
            <a href="${Shell.resolveAssetUrl(`verify/?id=${encodeURIComponent(c.certificate_number)}`)}" target="_blank" rel="noopener" class="px-2.5 py-1 rounded-lg border border-indigo-200 text-indigo-700 text-xs font-semibold mr-1">Verify</a>
            ${!revoked ? `<button type="button" data-revoke-cert="${Shell.escapeHtml(c.certificate_number)}" data-revoke-uuid="${Shell.escapeHtml(c.id || '')}" class="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 text-xs font-semibold">Revoke</button>` : `<span class="text-[11px] text-slate-400">${Shell.escapeHtml(c.revoked_reason || '')}</span>`}
          </td>
        </tr>
      `;
    }).join('');
  }

  function populateSettingsForm() {
    const s = Shell.getState().settings;
    document.getElementById('adm-set-site-url').value = s.siteUrl || '';
    document.getElementById('adm-set-center-name').value = s.centerName || 'QuizSthal';
    document.getElementById('adm-set-subtitle').value = s.subtitle || '';
    document.getElementById('adm-set-timer').value = s.timerMinutes || 30;
    document.getElementById('adm-set-pass').value = s.passPercent || 40;
    document.getElementById('adm-set-supa-url').value = s.supabaseUrl || '';
    document.getElementById('adm-set-supa-anon').value = s.supabaseAnonKey || '';
  }

  function bindAdminEvents() {
    const loginForm = document.getElementById('adm-login-form');
    if (loginForm) {
      loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('adm-login-email').value.trim();
        const password = document.getElementById('adm-login-password').value;
        const st = Shell.getState();
        try {
          await Supa.adminSignIn(email, password, st.settings);
          await refreshAllAdminData(true);
          switchAdminTab('overview');
          document.getElementById('adm-login-view').classList.add('hidden');
          document.getElementById('adm-dashboard-view').classList.remove('hidden');
          Shell.showToast('Signed in to QuizSthal Admin Panel.', 'success');
        } catch (err) {
          Shell.showToast(err && err.message ? err.message : 'Admin login failed.', 'error');
        }
      });
    }

    document.getElementById('adm-logout-btn').addEventListener('click', async () => {
      const st = Shell.getState();
      if (Supa) await Supa.adminSignOut(st.settings);
      document.getElementById('adm-dashboard-view').classList.add('hidden');
      document.getElementById('adm-login-view').classList.remove('hidden');
      Shell.showToast('Admin signed out.', 'info');
    });

    document.querySelectorAll('.admin-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchAdminTab(btn.getAttribute('data-admin-tab')));
    });

    document.getElementById('adm-refresh-all-btn').addEventListener('click', () => refreshAllAdminData(false));

    document.getElementById('adm-student-search').addEventListener('input', renderStudents);
    document.getElementById('adm-student-status-filter').addEventListener('change', renderStudents);

    document.getElementById('adm-students-tbody').addEventListener('click', async (e) => {
      const inspBtn = e.target.closest('[data-inspect-student]');
      if (inspBtn) return inspectStudent(inspBtn.getAttribute('data-inspect-student'));

      const togBtn = e.target.closest('[data-toggle-student]');
      if (togBtn) {
        const sid = togBtn.getAttribute('data-toggle-student');
        const nextStatus = togBtn.getAttribute('data-next-status');
        const st = Shell.getState();
        (st.students || []).forEach((s) => { if (s.id === sid) s.account_status = nextStatus; });
        adminStudents.forEach((s) => { if (s.id === sid) s.account_status = nextStatus; });
        Shell.saveState(st);
        if (Supa) await Supa.updateAdminStudentStatus(sid, nextStatus, st.settings);
        renderStudents();
        renderOverview();
        Shell.showToast(`Student marked ${nextStatus}.`, 'success');
      }
    });

    document.getElementById('adm-stu-modal-close').addEventListener('click', () => {
      document.getElementById('adm-student-modal').classList.add('hidden');
    });

    document.getElementById('adm-bank-selector').addEventListener('change', (e) => {
      selectedQuizBankId = e.target.value;
      renderBankQuestions();
    });
    document.getElementById('adm-q-search').addEventListener('input', renderBankQuestions);

    document.getElementById('adm-quizzes-list').addEventListener('click', async (e) => {
      const openBtn = e.target.closest('[data-open-bank]');
      if (openBtn) {
        selectedQuizBankId = openBtn.getAttribute('data-open-bank');
        document.getElementById('adm-bank-selector').value = selectedQuizBankId;
        renderBankQuestions();
        return;
      }
      const pubBtn = e.target.closest('[data-toggle-pub]');
      if (pubBtn) {
        const qid = pubBtn.getAttribute('data-toggle-pub');
        const st = Shell.getState();
        const qObj = (st.quizzes || []).find((q) => q.id === qid);
        if (qObj) {
          qObj.isPublished = qObj.isPublished === false;
          Shell.saveState(st);
          if (Supa) await Supa.upsertAdminQuiz({ ...qObj, questions: (st.courseBanks && st.courseBanks[qid]) || [] }, st.settings);
          renderQuizzesTab();
        }
      }
    });

    document.getElementById('adm-new-quiz-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const title = document.getElementById('adm-nq-title').value.trim();
      const category = document.getElementById('adm-nq-cat').value.trim() || 'Practice Quiz';
      const duration = Number(document.getElementById('adm-nq-dur').value) || 20;
      const passPct = Number(document.getElementById('adm-nq-pass').value) || 40;
      const id = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || `quiz-${Date.now()}`;

      const st = Shell.getState();
      const quizObj = { id, title, titleHi: '', category, description: `${category} assessment`, durationMinutes: duration, passPercent: passPct, questionLimit: 0, isPublished: true, isPractice: true };
      st.quizzes = st.quizzes || [];
      st.quizzes.push(quizObj);
      st.courseBanks = st.courseBanks || {};
      st.courseBanks[id] = st.courseBanks[id] || [];
      Shell.saveState(st);
      if (Supa) await Supa.upsertAdminQuiz({ ...quizObj, questions: st.courseBanks[id] }, st.settings);
      e.target.reset();
      selectedQuizBankId = id;
      renderQuizzesTab();
      renderOverview();
      Shell.showToast(`Created quiz "${title}".`, 'success');
    });

    document.getElementById('adm-add-q-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const st = Shell.getState();
      const q = {
        id: `q_${Date.now()}`,
        topic: document.getElementById('adm-aq-topic').value.trim() || 'General',
        prompt: document.getElementById('adm-aq-prompt').value.trim(),
        choices: [
          document.getElementById('adm-aq-c0').value.trim(),
          document.getElementById('adm-aq-c1').value.trim(),
          document.getElementById('adm-aq-c2').value.trim(),
          document.getElementById('adm-aq-c3').value.trim(),
        ],
        correctIndex: Number(document.getElementById('adm-aq-correct').value),
      };
      st.courseBanks[selectedQuizBankId] = st.courseBanks[selectedQuizBankId] || [];
      st.courseBanks[selectedQuizBankId].unshift(q);
      Shell.saveState(st);
      if (Supa) await Supa.upsertCourseBank(selectedQuizBankId, st.courseBanks[selectedQuizBankId], Core.getLocalDateStr(), st.settings);
      e.target.reset();
      renderBankQuestions();
      Shell.showToast('Question added & synced.', 'success');
    });

    document.getElementById('adm-questions-list').addEventListener('click', async (e) => {
      const delBtn = e.target.closest('[data-del-q]');
      if (!delBtn) return;
      const qid = delBtn.getAttribute('data-del-q');
      const st = Shell.getState();
      st.courseBanks[selectedQuizBankId] = (st.courseBanks[selectedQuizBankId] || []).filter((q) => q.id !== qid);
      Shell.saveState(st);
      if (Supa) await Supa.upsertCourseBank(selectedQuizBankId, st.courseBanks[selectedQuizBankId], Core.getLocalDateStr(), st.settings);
      renderBankQuestions();
      Shell.showToast('Question deleted.', 'info');
    });

    document.getElementById('adm-import-bank-input').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async () => {
        const parsed = Core.validateAndParseQuestionsImport(String(reader.result || ''));
        if (!parsed.ok) return Shell.showToast(parsed.errors[0] || 'Invalid JSON.', 'error');
        const st = Shell.getState();
        st.courseBanks[selectedQuizBankId] = parsed.questions;
        Shell.saveState(st);
        if (Supa) await Supa.upsertCourseBank(selectedQuizBankId, parsed.questions, Core.getLocalDateStr(), st.settings);
        renderQuizzesTab();
        Shell.showToast(`Imported ${parsed.validCount} questions into ${selectedQuizBankId}.`, 'success');
      };
      reader.readAsText(file);
    });

    document.getElementById('adm-c-reset-btn').addEventListener('click', () => {
      document.getElementById('adm-course-form').reset();
      document.getElementById('adm-c-pub').checked = false;
      document.getElementById('adm-c-html').checked = false;
    });

    document.getElementById('adm-course-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const rawId = document.getElementById('adm-c-id').value.trim();
      const id = Core.slugifyCourseId(rawId);
      const title = document.getElementById('adm-c-title').value.trim();
      if (!id || !title) return Shell.showToast('Provide a valid Course ID and Title.', 'error');

      const existing = getCourseRecord(id) || {};
      const cur = existing.curriculum && typeof existing.curriculum === 'object' ? { ...existing.curriculum } : {};
      const finalQuizId = Core.slugifyCourseId(document.getElementById('adm-c-quiz').value.trim());
      const templateType = id.replace(/-/g, '_').slice(0, 48) || 'course_assessment';

      const courseObj = {
        ...existing,
        id,
        slug: id,
        title,
        subtitle: document.getElementById('adm-c-subtitle').value.trim(),
        category: document.getElementById('adm-c-cat').value.trim() || 'Computer Course',
        badge_label: document.getElementById('adm-c-badge').value.trim(),
        duration_label: document.getElementById('adm-c-dur').value.trim() || 'Self-paced',
        pass_percent: Number(document.getElementById('adm-c-pass').value) || 60,
        final_quiz_id: finalQuizId,
        template_type: templateType,
        is_published: document.getElementById('adm-c-pub').checked,
        sort_order: existing.sort_order ?? getMergedCourses().length + 1,
        curriculum: {
          ...cur,
          finalQuizId,
          templateType,
          badgeLabel: document.getElementById('adm-c-badge').value.trim(),
          enableHtmlSandbox: document.getElementById('adm-c-html').checked,
          modules: Array.isArray(cur.modules) ? cur.modules : [],
        },
      };

      const res = await saveCourseToCloud(courseObj);
      Shell.showToast(res.synced ? `Course "${title}" saved to Supabase.` : `Saved "${title}" locally (sign in as Admin to sync).`, res.synced ? 'success' : 'warning');
    });

    document.getElementById('adm-courses-list').addEventListener('click', async (e) => {
      const editBtn = e.target.closest('[data-edit-course-meta]');
      if (editBtn) return populateCourseForm(getCourseRecord(editBtn.getAttribute('data-edit-course-meta')));

      const studioBtn = e.target.closest('[data-open-studio]');
      if (studioBtn) return openCourseStudio(studioBtn.getAttribute('data-open-studio'));

      const pubBtn = e.target.closest('[data-toggle-course-pub]');
      if (pubBtn) {
        const course = getCourseRecord(pubBtn.getAttribute('data-toggle-course-pub'));
        if (!course) return;
        course.is_published = course.is_published === false;
        const res = await saveCourseToCloud(course);
        Shell.showToast(res.synced ? `${course.title}: ${course.is_published ? 'Published' : 'Unpublished (Draft)'}` : 'Sign in as Admin to sync.', res.synced ? 'success' : 'warning');
      }
    });

    document.getElementById('adm-add-module-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const course = getCourseRecord(studioCourseId);
      if (!course) return;
      const mTitle = document.getElementById('adm-mod-title-input').value.trim();
      if (!mTitle) return;
      course.curriculum = course.curriculum || { modules: [] };
      course.curriculum.modules = course.curriculum.modules || [];
      course.curriculum.modules.push({
        id: `${course.id}-m${course.curriculum.modules.length + 1}-${Date.now().toString().slice(-4)}`,
        title: mTitle,
        lessons: [],
      });
      studioModuleIdx = course.curriculum.modules.length - 1;
      e.target.reset();
      renderStudioModules();
      loadLessonIntoEditor(-1);
      await saveCourseToCloud(course);
    });

    document.getElementById('adm-modules-list').addEventListener('click', async (e) => {
      const course = getCourseRecord(studioCourseId);
      if (!course || !course.curriculum || !Array.isArray(course.curriculum.modules)) return;
      const mods = course.curriculum.modules;

      const sel = e.target.closest('[data-select-mod]');
      if (sel) {
        studioModuleIdx = Number(sel.getAttribute('data-select-mod'));
        renderStudioModules();
        const ls = (mods[studioModuleIdx] && mods[studioModuleIdx].lessons) || [];
        return loadLessonIntoEditor(ls.length > 0 ? 0 : -1);
      }

      const mov = e.target.closest('[data-move-mod]');
      if (mov) {
        const [idxStr, deltaStr] = mov.getAttribute('data-move-mod').split(':');
        const idx = Number(idxStr);
        const next = idx + Number(deltaStr);
        if (next < 0 || next >= mods.length) return;
        [mods[idx], mods[next]] = [mods[next], mods[idx]];
        studioModuleIdx = next;
        renderStudioModules();
        return saveCourseToCloud(course);
      }

      const del = e.target.closest('[data-del-mod]');
      if (del) {
        const idx = Number(del.getAttribute('data-del-mod'));
        if (!window.confirm(`Delete module "${mods[idx].title}" and its lessons?`)) return;
        mods.splice(idx, 1);
        studioModuleIdx = Math.max(0, Math.min(studioModuleIdx, mods.length - 1));
        renderStudioModules();
        loadLessonIntoEditor(-1);
        return saveCourseToCloud(course);
      }
    });

    document.getElementById('adm-lessons-list').addEventListener('click', async (e) => {
      const course = getCourseRecord(studioCourseId);
      const mods = (course && course.curriculum && course.curriculum.modules) || [];
      const mod = mods[studioModuleIdx];
      if (!mod) return;
      const lessons = mod.lessons || [];

      const sel = e.target.closest('[data-select-lesson]');
      if (sel) return loadLessonIntoEditor(Number(sel.getAttribute('data-select-lesson')));

      const mov = e.target.closest('[data-move-lesson]');
      if (mov) {
        const [idxStr, deltaStr] = mov.getAttribute('data-move-lesson').split(':');
        const idx = Number(idxStr);
        const next = idx + Number(deltaStr);
        if (next < 0 || next >= lessons.length) return;
        [lessons[idx], lessons[next]] = [lessons[next], lessons[idx]];
        studioLessonIdx = next;
        renderStudioLessons();
        return saveCourseToCloud(course);
      }
    });

    document.getElementById('adm-new-lesson-btn').addEventListener('click', () => loadLessonIntoEditor(-1));
    document.getElementById('adm-l-yt-url').addEventListener('input', () => updateAdminYtStatusAndPreview(false));
    document.getElementById('adm-l-yt-thumb').addEventListener('input', () => updateAdminYtStatusAndPreview(false));
    document.getElementById('adm-l-yt-preview-btn').addEventListener('click', () => {
      const vid = updateAdminYtStatusAndPreview(true);
      if (!vid) Shell.showToast('Enter a valid YouTube URL or 11-character Video ID to preview.', 'error');
    });

    document.getElementById('adm-lesson-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const course = getCourseRecord(studioCourseId);
      if (!course || !course.curriculum || !Array.isArray(course.curriculum.modules) || !course.curriculum.modules[studioModuleIdx]) {
        return Shell.showToast('Create/select a module first.', 'warning');
      }
      const mod = course.curriculum.modules[studioModuleIdx];
      mod.lessons = mod.lessons || [];

      const rawYt = document.getElementById('adm-l-yt-url').value.trim();
      const vid = rawYt ? Core.extractYouTubeVideoId(rawYt) : '';
      if (rawYt && !vid) {
        return Shell.showToast('Invalid YouTube URL. Supported: youtube.com/watch?v=..., youtu.be/..., embed/..., shorts/...', 'error');
      }

      let practiceQuiz = [];
      const pQuizRaw = document.getElementById('adm-l-pquiz-json').value.trim();
      if (pQuizRaw) {
        const parsed = Core.validateAndParseQuestionsImport(pQuizRaw);
        if (!parsed.ok) return Shell.showToast(`Practice Quiz JSON error: ${parsed.errors[0]}`, 'error');
        practiceQuiz = parsed.questions;
      }

      const dayVal = Number(document.getElementById('adm-l-day').value);
      const lessonId = document.getElementById('adm-l-id').value.trim() || `${studioCourseId}-l${mod.lessons.length + 1}`;
      const existingLesson = studioLessonIdx >= 0 && mod.lessons[studioLessonIdx] ? mod.lessons[studioLessonIdx] : {};
      const linesOf = (id) => document.getElementById(id).value.split('\n').map((s) => s.trim()).filter(Boolean);
      const pts = linesOf('adm-l-points');

      const nextLesson = {
        ...existingLesson,
        id: lessonId,
        title: document.getElementById('adm-l-title').value.trim(),
        shortTitle: document.getElementById('adm-l-short').value.trim() || document.getElementById('adm-l-title').value.trim(),
        isPublished: document.getElementById('adm-l-pub').checked,
        dayNumber: Number.isInteger(dayVal) && dayVal >= 1 && dayVal <= 30 ? dayVal : undefined,
        quizId: document.getElementById('adm-l-quiz-id').value.trim() || undefined,
        youtubeUrl: rawYt,
        youtubeVideoId: vid,
        videoTitle: document.getElementById('adm-l-yt-title').value.trim() || document.getElementById('adm-l-title').value.trim(),
        videoDuration: document.getElementById('adm-l-yt-dur').value.trim() || '10 Minutes',
        thumbnailUrl: Core.sanitizeExternalUrl(document.getElementById('adm-l-yt-thumb').value, true),
        videoDescription: document.getElementById('adm-l-yt-desc').value.trim(),
        videoPublished: document.getElementById('adm-l-yt-pub').checked,
        objective: document.getElementById('adm-l-obj').value.trim(),
        intro: document.getElementById('adm-l-intro').value.trim(),
        steps: linesOf('adm-l-steps'),
        importantPoints: pts,
        quickRevision: pts,
        example: document.getElementById('adm-l-example').value.trim(),
        miniTask: document.getElementById('adm-l-task').value.trim(),
        notesUrl: Core.sanitizeExternalUrl(document.getElementById('adm-l-notes-url').value, true),
        practiceFileUrl: Core.sanitizeExternalUrl(document.getElementById('adm-l-practice-url').value, true),
        hasHtmlSandbox: document.getElementById('adm-l-html').checked,
        starterHtml: document.getElementById('adm-l-starter-html').value,
        practiceQuiz,
      };

      if (studioLessonIdx >= 0 && mod.lessons[studioLessonIdx]) {
        mod.lessons[studioLessonIdx] = nextLesson;
      } else {
        mod.lessons.push(nextLesson);
        studioLessonIdx = mod.lessons.length - 1;
      }

      renderStudioModules();
      renderStudioLessons();
      const res = await saveCourseToCloud(course);
      if (Supa) {
        if (vid) {
          await Supa.upsertCourseVideo({
            courseId: course.id,
            moduleId: mod.id,
            lessonId: nextLesson.id,
            youtubeUrl: rawYt,
            youtubeVideoId: vid,
            videoTitle: nextLesson.videoTitle,
            thumbnailUrl: nextLesson.thumbnailUrl,
            durationLabel: nextLesson.videoDuration,
            description: nextLesson.videoDescription,
            displayOrder: studioLessonIdx + 1,
            isPublished: nextLesson.videoPublished && nextLesson.isPublished,
          }, Shell.getState().settings).catch(() => {});
        } else {
          await Supa.deleteCourseVideo(course.id, nextLesson.id, Shell.getState().settings).catch(() => {});
        }
      }
      Shell.showToast(res.synced ? `Saved lesson "${nextLesson.shortTitle}" to Supabase.` : 'Saved lesson locally (sign in as Admin to sync).', res.synced ? 'success' : 'warning');
    });

    document.getElementById('adm-l-delete-btn').addEventListener('click', async () => {
      const course = getCourseRecord(studioCourseId);
      const mod = course && course.curriculum && course.curriculum.modules && course.curriculum.modules[studioModuleIdx];
      if (!mod || studioLessonIdx < 0 || !mod.lessons[studioLessonIdx]) return;
      const removed = mod.lessons.splice(studioLessonIdx, 1)[0];
      if (Supa && removed) await Supa.deleteCourseVideo(course.id, removed.id, Shell.getState().settings).catch(() => {});
      renderStudioModules();
      loadLessonIntoEditor(-1);
      await saveCourseToCloud(course);
      Shell.showToast('Lesson removed.', 'info');
    });

    document.getElementById('adm-studio-sync-btn').addEventListener('click', async () => {
      const course = getCourseRecord(studioCourseId);
      if (!course) return;
      const res = await saveCourseToCloud(course);
      Shell.showToast(res.synced ? `Synced "${course.title}" curriculum to Supabase.` : 'Sign in as Admin to sync.', res.synced ? 'success' : 'warning');
    });

    document.getElementById('adm-cert-search').addEventListener('input', renderCertificatesTab);
    document.getElementById('adm-certs-tbody').addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-revoke-cert]');
      if (!btn) return;
      const certNo = btn.getAttribute('data-revoke-cert');
      const certUuid = btn.getAttribute('data-revoke-uuid');
      const reason = window.prompt(`Enter revocation reason for Certificate ${certNo}:`, 'Invalid or disputed submission');
      if (!reason) return;
      const st = Shell.getState();
      (st.certificates || []).forEach((c) => {
        if (c.certificate_number === certNo) {
          c.status = 'revoked';
          c.revoked_reason = reason;
        }
      });
      adminCertificates.forEach((c) => {
        if (c.certificate_number === certNo) {
          c.status = 'revoked';
          c.revoked_reason = reason;
        }
      });
      Shell.saveState(st);
      if (Supa && certUuid) await Supa.revokeAdminCertificate(certUuid, reason, st.settings);
      renderCertificatesTab();
      Shell.showToast(`Certificate ${certNo} revoked.`, 'warning');
    });

    document.getElementById('adm-settings-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const st = Shell.getState();
      st.settings = Core.sanitizeSettings({
        ...st.settings,
        siteUrl: document.getElementById('adm-set-site-url').value.trim(),
        centerName: document.getElementById('adm-set-center-name').value.trim(),
        subtitle: document.getElementById('adm-set-subtitle').value.trim(),
        timerMinutes: Number(document.getElementById('adm-set-timer').value),
        passPercent: Number(document.getElementById('adm-set-pass').value),
        supabaseUrl: document.getElementById('adm-set-supa-url').value.trim(),
        supabaseAnonKey: document.getElementById('adm-set-supa-anon').value.trim(),
      });
      Shell.saveState(st);
      const res = Supa ? await Supa.upsertPortalSettings(st.settings, st.settings) : { synced: false };
      Shell.showToast(res.synced ? 'Settings saved & synced.' : 'Settings saved locally.', 'success');
    });
  }

  async function initAdminPage() {
    bindAdminEvents();
    const existingSession = Supa ? Supa.loadAdminSession() : null;
    if (existingSession) {
      await refreshAllAdminData(true);
      switchAdminTab('overview');
      document.getElementById('adm-login-view').classList.add('hidden');
      document.getElementById('adm-dashboard-view').classList.remove('hidden');
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initAdminPage);
  else initAdminPage();
}());
