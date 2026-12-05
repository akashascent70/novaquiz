(function () {
  'use strict';

  const Core = window.QuizSthalCore;
  const Supa = window.QuizSthalSupabase;
  const Shell = window.QuizSthalShell;

  let activeTab = 'overview';
  let adminStudents = [];
  let adminCertificates = [];
  let selectedQuizBankId = 'it';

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
      const [stuRes, attRes, certRes, bankRes] = await Promise.all([
        Supa.fetchAdminStudents(st.settings),
        Supa.fetchAdminAttempts(st.settings),
        Supa.fetchAdminCertificates(st.settings),
        Supa.fetchCloudBanksAndSettings(st.settings),
      ]);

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
    document.getElementById('adm-stat-total-courses').textContent = '4';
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

  function renderCoursesTab() {
    const st = Shell.getState();
    const courses = [
      { id: 'computer-basics', title: 'Computer Basics: Zero to Hero', modules: 7, lessons: 18, passPercent: 60 },
      { id: '30-days-challenge', title: '30 Days Computer Challenge', modules: 4, lessons: 30, passPercent: 60 },
      { id: 'ms-office', title: 'Complete MS Office Course', modules: 4, lessons: 24, passPercent: 60 },
      { id: 'other-courses', title: 'Other Existing Skill Tracks (IT, Soft Skills, Tailoring, Typing)', modules: 5, lessons: 10, passPercent: 40 },
    ];
    const wrap = document.getElementById('adm-courses-list');
    wrap.innerHTML = courses.map((c) => `
      <div class="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 class="font-bold text-sm text-slate-900">${Shell.escapeHtml(c.title)}</h4>
          <p class="text-xs text-slate-500 mt-0.5">${c.modules} Modules • ${c.lessons} Lessons/Days • Pass Rule: ${c.passPercent}%</p>
        </div>
        <button type="button" data-sync-course="${c.id}" class="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold">Publish Metadata to Cloud</button>
      </div>
    `).join('');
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

    document.getElementById('adm-courses-list').addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-sync-course]');
      if (!btn || !Supa) return;
      const cid = btn.getAttribute('data-sync-course');
      const st = Shell.getState();
      const res = await Supa.upsertAdminCourse({ id: cid, slug: cid, title: cid, isPublished: true }, st.settings);
      Shell.showToast(res.synced ? `Course "${cid}" synced to Supabase.` : 'Sign in to Supabase Admin to sync courses.', res.synced ? 'success' : 'warning');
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
