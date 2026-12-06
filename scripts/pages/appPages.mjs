export function getAppPages() {
  return [
    {
      relPath: 'quiz/index.html',
      rootPrefix: '../',
      title: 'Student Quiz Portal — IT Skills, Soft Skills, Tailoring & Mock Tests | QuizSthal',
      description: 'Attempt free bilingual online quizzes on QuizSthal with question palette, countdown timer, mark for review, auto-resume, server-side scoring, and certificates.',
      activeNav: 'quiz',
      extraScripts: ['assets/js/quizsthal-questions-it.js', 'assets/js/quizsthal-certificate.js', 'assets/js/quizsthal-quiz.js'],
      contentHtml: `
    <div id="quiz-view-catalog" class="space-y-6">
      <div id="quiz-resume-banner" class="hidden rounded-2xl bg-amber-50 border-2 border-amber-300 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span class="inline-block px-2.5 py-0.5 rounded-full bg-amber-200 text-amber-900 text-xs font-bold mb-1">Auto-Saved Attempt Found</span>
          <h2 class="text-base font-extrabold text-slate-900">Resume Your Unfinished Quiz</h2>
          <p id="quiz-resume-meta" class="text-xs text-slate-700 mt-0.5"></p>
        </div>
        <div class="flex gap-2">
          <button id="quiz-resume-btn" type="button" class="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs sm:text-sm font-semibold">Resume Quiz</button>
          <button id="quiz-discard-btn" type="button" class="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-semibold">Discard</button>
        </div>
      </div>

      <section class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span class="inline-block px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold mb-2">Student Quiz</span>
          <h1 class="text-2xl sm:text-3xl font-extrabold text-slate-900">Practice Tests &amp; Skill Assessments</h1>
          <p class="text-sm text-slate-600 mt-1">Select a quiz below. Progress auto-saves on every answer and scores are verified cleanly.</p>
        </div>
        <div id="quiz-category-filters" class="flex flex-wrap gap-1.5"></div>
      </section>

      <section id="quiz-catalog-grid" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5"></section>

      <section class="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-3">
        <h2 class="text-base font-extrabold text-slate-900">Recent Student Quiz Attempts</h2>
        <div id="quiz-history-list" class="space-y-2.5"></div>
      </section>
    </div>

    <section id="quiz-view-instructions" class="hidden max-w-2xl mx-auto bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-5">
      <button id="inst-back-btn" type="button" class="text-xs font-semibold text-indigo-600 hover:underline">← Back to All Quizzes</button>
      <div>
        <span id="inst-quiz-category" class="inline-block px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold mb-2">Quiz</span>
        <h2 id="inst-quiz-title" class="text-2xl font-extrabold text-slate-900">Quiz Instructions</h2>
        <p id="inst-quiz-desc" class="text-sm text-slate-600 mt-1"></p>
      </div>

      <div class="grid grid-cols-3 gap-3 text-center">
        <div class="p-3 rounded-xl bg-slate-50 border border-slate-200">
          <div class="text-[11px] font-semibold text-slate-500 uppercase">Questions</div>
          <div id="inst-q-count" class="text-base font-extrabold text-slate-900 mt-0.5">—</div>
        </div>
        <div class="p-3 rounded-xl bg-slate-50 border border-slate-200">
          <div class="text-[11px] font-semibold text-slate-500 uppercase">Duration</div>
          <div id="inst-time" class="text-base font-extrabold text-slate-900 mt-0.5">—</div>
        </div>
        <div class="p-3 rounded-xl bg-slate-50 border border-slate-200">
          <div class="text-[11px] font-semibold text-slate-500 uppercase">Passing</div>
          <div id="inst-pass" class="text-base font-extrabold text-emerald-700 mt-0.5">—</div>
        </div>
      </div>

      <div id="inst-signedin-info" class="hidden rounded-xl bg-indigo-50 border border-indigo-200 p-3.5 text-xs sm:text-sm text-indigo-900">
        Taking quiz as: <strong id="inst-signedin-name">Student</strong>
      </div>

      <form id="inst-start-form" class="space-y-4">
        <div id="inst-guest-fields" class="space-y-3">
          <p class="text-xs text-slate-500">Enter your details below (or <a href="../auth/" class="text-indigo-600 font-semibold hover:underline">Login to your account</a>):</p>
          <div>
            <label for="inst-reg-name" class="block text-xs font-bold text-slate-700 mb-1">Full Name <span class="text-rose-500">*</span></label>
            <input id="inst-reg-name" type="text" required placeholder="e.g. Rahul Kumar" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label for="inst-reg-phone" class="block text-xs font-bold text-slate-700 mb-1">10-Digit Mobile <span class="text-rose-500">*</span></label>
              <input id="inst-reg-phone" type="tel" required pattern="[0-9]{10}" maxlength="10" placeholder="9876543210" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label for="inst-reg-email" class="block text-xs font-bold text-slate-700 mb-1">Email (Optional)</label>
              <input id="inst-reg-email" type="email" placeholder="student@example.com" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
            </div>
          </div>
        </div>
        <button id="inst-start-btn" type="submit" class="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white font-bold text-sm">Start Quiz Now →</button>
      </form>
    </section>

    <section id="quiz-view-live" class="hidden space-y-5">
      <div class="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 sticky top-[4.25rem] z-20">
        <div>
          <h2 id="live-quiz-title" class="font-extrabold text-sm sm:text-base text-slate-900">Quiz</h2>
          <div id="live-quiz-student" class="text-xs text-slate-500">Student</div>
        </div>
        <div class="flex items-center gap-2">
          <div id="live-timer-box" class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 font-bold text-sm">
            <span id="live-timer-text">30:00</span>
          </div>
          <button id="live-pause-btn" type="button" class="px-3 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold">Pause</button>
          <button id="live-submit-btn" type="button" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold">Submit Quiz</button>
        </div>
      </div>

      <div id="live-back-alert" class="hidden rounded-xl bg-amber-50 border border-amber-300 p-3 text-xs text-amber-900">
        Back navigation was paused to protect your active quiz progress. Use <strong>Pause</strong> or <strong>Submit Quiz</strong> when ready.
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div class="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-5 sm:p-7 shadow-xs">
          <div class="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-500 mb-2">
            <span id="live-progress-label">Question 1 of 10</span>
            <div class="flex items-center gap-2">
              <span id="live-topic-badge" class="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700">Topic</span>
              <button id="live-mark-btn" type="button" aria-pressed="false" class="px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200">Mark for Review</button>
            </div>
          </div>
          <div class="w-full h-2 bg-slate-100 rounded-full overflow-hidden mb-5">
            <div id="live-progress-bar" class="h-full bg-indigo-600 rounded-full" style="width: 5%"></div>
          </div>

          <h3 id="live-question-prompt" class="text-lg font-bold text-slate-900 mb-5">Question...</h3>
          <div id="live-options-list" class="space-y-3 mb-6"></div>

          <div class="flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-slate-100">
            <button id="live-prev-btn" type="button" class="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold disabled:opacity-40">← Previous</button>
            <button id="live-clear-btn" type="button" class="text-xs font-semibold text-slate-500 hover:text-slate-800">Clear Choice</button>
            <button id="live-next-btn" type="button" class="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold">Next →</button>
          </div>
        </div>

        <aside class="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-bold text-slate-800">Question Palette</h3>
            <span id="live-palette-summary" class="text-xs font-semibold text-indigo-600">0/0</span>
          </div>
          <div id="live-palette-grid" class="grid grid-cols-5 sm:grid-cols-10 lg:grid-cols-5 gap-1.5 max-h-72 overflow-y-auto"></div>
        </aside>
      </div>
    </section>

    <section id="quiz-view-result" class="hidden space-y-6 max-w-3xl mx-auto">
      <div class="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs text-center">
        <span id="res-status-pill" class="inline-flex px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-700 mb-2">PASSED</span>
        <h2 id="res-headline" class="text-2xl font-extrabold text-slate-900">Result Summary</h2>
        <p id="res-subline" class="text-xs sm:text-sm text-slate-500 mt-1 mb-5"></p>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
          <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200"><div id="res-score" class="text-xl font-extrabold text-indigo-600">0/0</div><div class="text-xs text-slate-500">Score</div></div>
          <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200"><div id="res-percent" class="text-xl font-extrabold text-slate-900">0%</div><div class="text-xs text-slate-500">Percentage</div></div>
          <div class="p-3.5 rounded-xl bg-emerald-50 border border-emerald-100"><div id="res-correct" class="text-xl font-extrabold text-emerald-700">0</div><div class="text-xs text-emerald-700">Correct</div></div>
          <div class="p-3.5 rounded-xl bg-rose-50 border border-rose-100"><div id="res-wrong" class="text-xl font-extrabold text-rose-700">0</div><div class="text-xs text-rose-700">Wrong</div></div>
        </div>
        <div class="flex flex-wrap justify-center gap-3">
          <button id="res-claim-cert-btn" type="button" class="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold">Download PDF Certificate</button>
          <a href="../dashboard/" class="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold">Open Dashboard</a>
          <button id="res-back-catalog-btn" type="button" class="px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold">All Quizzes</button>
        </div>
      </div>

      <div class="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-3">
        <h3 class="text-base font-extrabold text-slate-900">Topic Breakdown</h3>
        <div id="res-topic-breakdown" class="space-y-3"></div>
      </div>

      <div class="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-base font-extrabold text-slate-900">Answer Review</h3>
          <div class="flex gap-1.5">
            <button type="button" data-res-filter="all" class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white">All</button>
            <button type="button" data-res-filter="wrong" class="px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 text-slate-600">Wrong</button>
            <button type="button" data-res-filter="marked" class="px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 text-slate-600">Marked</button>
          </div>
        </div>
        <div id="res-answer-review" class="space-y-3"></div>
      </div>
    </section>`,
    },
    {
      relPath: 'auth/index.html',
      rootPrefix: '../',
      title: 'Student Login & Registration | QuizSthal',
      description: 'Register a free QuizSthal student account or sign in to save your 30-day challenge progress, quiz history, and downloadable PDF certificates.',
      robots: 'noindex, follow',
      extraScripts: ['assets/js/quizsthal-auth.js'],
      contentHtml: `
    <div class="max-w-md mx-auto space-y-4">
      <div id="auth-already-signed-in" class="hidden rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex items-center justify-between gap-3">
        <div class="text-xs text-emerald-900">Signed in as <strong id="auth-current-name">Student</strong></div>
        <a href="../dashboard/" class="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold">Go to Dashboard →</a>
      </div>

      <div class="bg-white rounded-2xl border border-slate-200 p-6 sm:p-7 shadow-xs space-y-5">
        <div class="flex gap-2 border-b border-slate-100 pb-3">
          <button id="auth-tab-login" data-auth-tab="login" type="button" class="px-4 py-2 rounded-xl text-sm font-semibold bg-indigo-600 text-white">Login</button>
          <button id="auth-tab-register" data-auth-tab="register" type="button" class="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600">Register</button>
          <button id="auth-tab-forgot" data-auth-tab="forgot" type="button" class="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600">Forgot</button>
        </div>

        <form id="student-login-form" class="space-y-4" data-panel="login">
          <div id="auth-panel-login" class="space-y-4">
            <h1 class="text-xl font-extrabold text-slate-900">Student Login</h1>
            <div>
              <label for="login-email" class="block text-xs font-bold text-slate-700 mb-1">Email Address</label>
              <input id="login-email" type="email" required autocomplete="email" placeholder="student@example.com" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label for="login-password" class="block text-xs font-bold text-slate-700 mb-1">Password</label>
              <input id="login-password" type="password" required autocomplete="current-password" placeholder="••••••••" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
            </div>
            <button id="login-submit-btn" type="submit" class="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold">Login to QuizSthal</button>
          </div>
        </form>

        <div id="auth-panel-register" class="hidden space-y-4">
          <h2 class="text-xl font-extrabold text-slate-900">Create Free Student Account</h2>
          <form id="student-register-account-form" class="space-y-3.5">
            <div>
              <label for="reg-full-name" class="block text-xs font-bold text-slate-700 mb-1">Full Name <span class="text-rose-500">*</span></label>
              <input id="reg-full-name" type="text" required autocomplete="name" placeholder="e.g. Priya Sharma" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label for="reg-email" class="block text-xs font-bold text-slate-700 mb-1">Email Address <span class="text-rose-500">*</span></label>
              <input id="reg-email" type="email" required autocomplete="email" placeholder="priya@example.com" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label for="reg-mobile" class="block text-xs font-bold text-slate-700 mb-1">10-Digit Mobile Number <span class="text-rose-500">*</span></label>
              <input id="reg-mobile" type="tel" required pattern="[0-9]{10}" maxlength="10" placeholder="9876543210" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label for="reg-password" class="block text-xs font-bold text-slate-700 mb-1">Password (min 6 chars) <span class="text-rose-500">*</span></label>
              <input id="reg-password" type="password" required minlength="6" autocomplete="new-password" placeholder="Create password" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
            </div>
            <button id="reg-submit-btn" type="submit" class="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold">Create Student Account</button>
          </form>
        </div>

        <div id="auth-panel-forgot" class="hidden space-y-4">
          <h2 class="text-xl font-extrabold text-slate-900">Reset Password</h2>
          <form id="student-forgot-form" class="space-y-3.5">
            <div>
              <label for="forgot-email" class="block text-xs font-bold text-slate-700 mb-1">Registered Email</label>
              <input id="forgot-email" type="email" required placeholder="student@example.com" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
            </div>
            <button type="submit" class="w-full py-2.5 rounded-xl bg-slate-900 text-white text-sm font-bold">Send Reset Link</button>
          </form>
        </div>
      </div>
    </div>`,
    },
    {
      relPath: 'dashboard/index.html',
      rootPrefix: '../',
      title: 'Student Dashboard | QuizSthal',
      description: 'Personal student dashboard on QuizSthal: Resume learning, track 30-Day Challenge progress, quiz results, and download PDF certificates.',
      robots: 'noindex, nofollow',
      extraScripts: ['assets/js/quizsthal-certificate.js', 'assets/js/quizsthal-dashboard.js'],
      contentHtml: `
    <div id="dash-auth-gate" class="hidden max-w-md mx-auto bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-4">
      <h1 class="text-xl font-extrabold text-slate-900">Student Dashboard</h1>
      <p class="text-sm text-slate-600">Sign in to view your enrolled courses, 30-day challenge progress, quiz history, and certificates.</p>
      <div class="flex justify-center gap-3">
        <a href="../auth/?next=dashboard/" class="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-bold">Login</a>
        <a href="../auth/?mode=register&amp;next=dashboard/" class="px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-sm font-bold">Register</a>
      </div>
    </div>

    <div id="dash-main-content" class="hidden space-y-6">
      <section class="bg-gradient-to-r from-indigo-700 to-teal-700 rounded-2xl p-6 text-white flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 id="dash-welcome-name" class="text-2xl font-extrabold">Welcome</h1>
          <p id="dash-profile-meta" class="text-xs sm:text-sm text-indigo-100 mt-1"></p>
        </div>
        <div class="flex flex-wrap items-center gap-3">
          <div class="bg-white/15 rounded-xl px-4 py-2 text-center">
            <div class="text-[10px] uppercase font-bold text-amber-200">Quizzes</div>
            <div id="dash-stat-quizzes" class="text-lg font-extrabold">0</div>
          </div>
          <div class="bg-white/15 rounded-xl px-4 py-2 text-center">
            <div class="text-[10px] uppercase font-bold text-amber-200">Certificates</div>
            <div id="dash-stat-certs" class="text-lg font-extrabold">0</div>
          </div>
          <a id="dash-resume-btn" href="../learn/" class="px-4 py-2.5 rounded-xl bg-white text-indigo-800 hover:bg-indigo-50 text-xs sm:text-sm font-extrabold">Resume Learning →</a>
        </div>
      </section>

      <div class="text-xs font-semibold text-indigo-800 bg-indigo-50 border border-indigo-200 rounded-xl px-4 py-2.5">
        Quick Resume: <span id="dash-resume-label">Continue your learning path</span>
      </div>

      <section class="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-2">
        <div class="flex items-center justify-between">
          <h2 class="text-base font-extrabold text-slate-900">30 Days Computer Challenge Progress</h2>
          <span id="dash-challenge-days" class="text-sm font-extrabold text-indigo-600">0 / 30 Days</span>
        </div>
        <div class="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
          <div id="dash-challenge-bar" class="h-full bg-indigo-600 rounded-full" style="width:0%"></div>
        </div>
        <p id="dash-challenge-hint" class="text-xs text-slate-500"></p>
      </section>

      <section class="space-y-3">
        <h2 class="text-lg font-extrabold text-slate-900">Learning Paths Progress</h2>
        <div id="dash-courses-list" class="grid grid-cols-1 md:grid-cols-3 gap-4"></div>
      </section>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section class="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
          <h2 class="text-base font-extrabold text-slate-900">Earned Certificates</h2>
          <div id="dash-certs-list" class="space-y-3"></div>
        </section>
        <section class="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
          <h2 class="text-base font-extrabold text-slate-900">Recent Quiz Results</h2>
          <div id="dash-results-list" class="space-y-2.5"></div>
        </section>
      </div>

      <section class="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs max-w-xl">
        <h2 class="text-base font-extrabold text-slate-900 mb-3">Student Profile</h2>
        <form id="dash-profile-form" class="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div>
            <label for="dash-edit-name" class="block text-xs font-bold text-slate-700 mb-1">Full Name</label>
            <input id="dash-edit-name" type="text" required class="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label for="dash-edit-phone" class="block text-xs font-bold text-slate-700 mb-1">Mobile Number</label>
            <input id="dash-edit-phone" type="tel" required pattern="[0-9]{10}" maxlength="10" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </div>
          <button type="submit" class="px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold">Save Profile</button>
        </form>
      </section>
    </div>`,
    },
    {
      relPath: 'verify/index.html',
      rootPrefix: '../',
      title: 'Public Certificate Verification | QuizSthal',
      description: 'Verify any QuizSthal Course Completion Certificate publicly using its unique Certificate Number (e.g. QS-2026-000101) or QR code.',
      extraScripts: ['assets/js/quizsthal-verify.js'],
      contentHtml: `
    <div class="max-w-2xl mx-auto space-y-6">
      <section class="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-4">
        <span class="inline-block px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold">Official Registry</span>
        <h1 class="text-2xl sm:text-3xl font-extrabold text-slate-900">Verify QuizSthal Certificate</h1>
        <p class="text-sm text-slate-600">Enter the Certificate Number printed on the certificate (or scan its QR code) to verify authenticity.</p>

        <form id="verify-search-form" class="flex flex-wrap gap-2">
          <label for="verify-input-id" class="sr-only">Certificate ID</label>
          <input id="verify-input-id" type="text" required placeholder="Enter Certificate ID (e.g. QS-2026-000101)" class="flex-1 min-w-[200px] px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-mono uppercase" />
          <button type="submit" class="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold">Verify Now</button>
        </form>
      </section>

      <div id="verify-empty-state" class="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs sm:text-sm text-slate-500">
        For student privacy, public verification displays only Certificate ID, Student Name, Course Name, Issue Date, Score/Grade, and Status.
      </div>

      <div id="verify-error-box" class="hidden rounded-2xl bg-rose-50 border border-rose-200 p-5 text-sm text-rose-800 font-semibold">
        <span id="verify-error-text">Certificate not found.</span>
      </div>

      <section id="verify-result-card" class="hidden bg-white rounded-2xl border-2 border-emerald-300 p-6 sm:p-8 shadow-xs space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <span id="verify-status-badge" class="inline-flex px-3 py-1 rounded-full text-xs font-extrabold uppercase bg-emerald-100 text-emerald-700">VALID CERTIFICATE</span>
          <span id="verify-cert-id" class="font-mono text-sm font-bold text-slate-700">QS-2026-000101</span>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div><div class="text-xs text-slate-500">Student Name</div><div id="verify-student-name" class="font-extrabold text-slate-900 text-base">—</div></div>
          <div><div class="text-xs text-slate-500">Course / Assessment</div><div id="verify-course-title" class="font-bold text-indigo-700">—</div></div>
          <div><div class="text-xs text-slate-500">Issue Date</div><div id="verify-issue-date" class="font-semibold text-slate-800">—</div></div>
          <div><div class="text-xs text-slate-500">Score &amp; Grade</div><div id="verify-score-grade" class="font-semibold text-slate-800">—</div></div>
        </div>
        <div id="verify-revoked-reason-wrap" class="hidden rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-900">
          <strong>Revocation Reason:</strong> <span id="verify-revoked-reason"></span>
        </div>
        <p class="text-[11px] text-slate-500 pt-2 border-t border-slate-100">
          QuizSthal Course Completion Certificate — Private platform completion credential, not affiliated with any Government agency, University, AICTE, UGC, or NSDC.
        </p>
      </section>
    </div>`,
    },
    {
      relPath: 'admin/index.html',
      rootPrefix: '../',
      title: 'Admin Panel | QuizSthal',
      description: 'Protected QuizSthal Admin Panel for managing students, quizzes, courses, 30-day challenge, and certificates.',
      robots: 'noindex, nofollow',
      extraScripts: ['assets/js/quizsthal-questions-it.js', 'assets/js/quizsthal-admin.js'],
      contentHtml: `
    <section id="adm-login-view" class="max-w-md mx-auto bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-4">
      <h1 class="text-xl font-extrabold text-slate-900">QuizSthal Admin Login</h1>
      <p class="text-xs text-slate-500">Sign in with your Supabase allow-listed administrator email and password.</p>
      <form id="adm-login-form" class="space-y-4">
        <div>
          <label for="adm-login-email" class="block text-xs font-bold text-slate-700 mb-1">Admin Email</label>
          <input id="adm-login-email" type="email" required autocomplete="email" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
        </div>
        <div>
          <label for="adm-login-password" class="block text-xs font-bold text-slate-700 mb-1">Password</label>
          <input id="adm-login-password" type="password" required autocomplete="current-password" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
        </div>
        <button type="submit" class="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold">Sign In to Admin Panel</button>
      </form>
    </section>

    <section id="adm-dashboard-view" class="hidden space-y-6">
      <div class="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-xl font-extrabold text-slate-900">QuizSthal Admin Panel</h1>
          <p class="text-xs text-slate-500">Real-time Students, Quizzes, Courses, 30-Day Challenge &amp; Certificate Registry</p>
        </div>
        <div class="flex gap-2">
          <button id="adm-refresh-all-btn" type="button" class="px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold">Sync Backend</button>
          <button id="adm-logout-btn" type="button" class="px-3.5 py-2 rounded-xl border border-rose-200 text-rose-600 text-xs font-semibold">Logout</button>
        </div>
      </div>

      <div class="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button data-admin-tab="overview" type="button" class="admin-tab-btn px-4 py-2 rounded-xl text-sm font-semibold bg-indigo-600 text-white">Overview</button>
        <button data-admin-tab="students" type="button" class="admin-tab-btn px-4 py-2 rounded-xl text-sm font-semibold text-slate-600">Students</button>
        <button data-admin-tab="quizzes" type="button" class="admin-tab-btn px-4 py-2 rounded-xl text-sm font-semibold text-slate-600">Quizzes &amp; Banks</button>
        <button data-admin-tab="courses" type="button" class="admin-tab-btn px-4 py-2 rounded-xl text-sm font-semibold text-slate-600">Courses &amp; 30-Day</button>
        <button data-admin-tab="certificates" type="button" class="admin-tab-btn px-4 py-2 rounded-xl text-sm font-semibold text-slate-600">Certificates</button>
        <button data-admin-tab="settings" type="button" class="admin-tab-btn px-4 py-2 rounded-xl text-sm font-semibold text-slate-600">Settings</button>
      </div>

      <div id="admin-tab-overview" class="space-y-6">
        <div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          <div class="bg-white rounded-xl border border-slate-200 p-4"><div class="text-[11px] font-bold text-slate-500">Total Students</div><div id="adm-stat-total-students" class="text-2xl font-extrabold text-indigo-600">0</div></div>
          <div class="bg-white rounded-xl border border-slate-200 p-4"><div class="text-[11px] font-bold text-slate-500">Active Students</div><div id="adm-stat-active-students" class="text-2xl font-extrabold text-emerald-600">0</div></div>
          <div class="bg-white rounded-xl border border-slate-200 p-4"><div class="text-[11px] font-bold text-slate-500">Quizzes</div><div id="adm-stat-total-quizzes" class="text-2xl font-extrabold text-slate-900">0</div></div>
          <div class="bg-white rounded-xl border border-slate-200 p-4"><div class="text-[11px] font-bold text-slate-500">Courses</div><div id="adm-stat-total-courses" class="text-2xl font-extrabold text-slate-900">4</div></div>
          <div class="bg-white rounded-xl border border-slate-200 p-4"><div class="text-[11px] font-bold text-slate-500">Quiz Attempts</div><div id="adm-stat-total-attempts" class="text-2xl font-extrabold text-blue-600">0</div></div>
          <div class="bg-white rounded-xl border border-slate-200 p-4"><div class="text-[11px] font-bold text-slate-500">Completions</div><div id="adm-stat-course-completions" class="text-2xl font-extrabold text-teal-600">0</div></div>
          <div class="bg-white rounded-xl border border-slate-200 p-4"><div class="text-[11px] font-bold text-slate-500">Certificates</div><div id="adm-stat-certs-issued" class="text-2xl font-extrabold text-amber-600">0</div></div>
        </div>
        <div class="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h2 class="text-sm font-extrabold text-slate-900">Recent Quiz Attempts</h2>
          <div id="adm-overview-recent-attempts" class="space-y-2"></div>
        </div>
      </div>

      <div id="admin-tab-students" class="hidden space-y-4">
        <div class="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap gap-3">
          <input id="adm-student-search" type="text" placeholder="Search student name, email, or mobile..." class="flex-1 min-w-[200px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm" />
          <select id="adm-student-status-filter" class="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white">
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
          </select>
        </div>
        <div class="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
          <table class="w-full text-left border-collapse text-sm">
            <thead><tr class="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600 uppercase"><th class="py-3 px-4">Student Name</th><th class="py-3 px-4">Email</th><th class="py-3 px-4">Mobile</th><th class="py-3 px-4">Attempts</th><th class="py-3 px-4">Status</th><th class="py-3 px-4 text-right">Actions</th></tr></thead>
            <tbody id="adm-students-tbody" class="divide-y divide-slate-100"></tbody>
          </table>
        </div>
      </div>

      <div id="admin-tab-quizzes" class="hidden space-y-5">
        <form id="adm-new-quiz-form" class="bg-white rounded-2xl border border-slate-200 p-5 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
          <div class="sm:col-span-2"><label for="adm-nq-title" class="block text-xs font-bold mb-1">New Quiz Title</label><input id="adm-nq-title" required placeholder="e.g. Excel Formulas Quiz" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" /></div>
          <div><label for="adm-nq-cat" class="block text-xs font-bold mb-1">Category</label><input id="adm-nq-cat" value="Practice Quiz" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" /></div>
          <div class="grid grid-cols-2 gap-2">
            <div><label for="adm-nq-dur" class="block text-xs font-bold mb-1">Mins</label><input id="adm-nq-dur" type="number" value="20" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" /></div>
            <div><label for="adm-nq-pass" class="block text-xs font-bold mb-1">Pass%</label><input id="adm-nq-pass" type="number" value="40" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" /></div>
          </div>
          <button type="submit" class="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold">+ Create Quiz</button>
        </form>

        <div id="adm-quizzes-list" class="grid grid-cols-1 md:grid-cols-2 gap-3"></div>

        <div class="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <select id="adm-bank-selector" class="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"></select>
            <input id="adm-q-search" type="text" placeholder="Search questions..." class="flex-1 min-w-[160px] px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            <label class="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold cursor-pointer">
              Import JSON <input id="adm-import-bank-input" type="file" accept=".json" class="hidden" />
            </label>
          </div>
          <form id="adm-add-q-form" class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-4 rounded-xl bg-slate-50 border border-slate-200">
            <input id="adm-aq-topic" placeholder="Topic" required class="px-3 py-2 rounded-lg border border-slate-300 text-xs" />
            <select id="adm-aq-correct" class="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"><option value="0">Correct: A</option><option value="1">Correct: B</option><option value="2">Correct: C</option><option value="3">Correct: D</option></select>
            <input id="adm-aq-prompt" placeholder="Question prompt..." required class="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-300 text-xs" />
            <input id="adm-aq-c0" placeholder="Option A" required class="px-3 py-2 rounded-lg border border-slate-300 text-xs" />
            <input id="adm-aq-c1" placeholder="Option B" required class="px-3 py-2 rounded-lg border border-slate-300 text-xs" />
            <input id="adm-aq-c2" placeholder="Option C" required class="px-3 py-2 rounded-lg border border-slate-300 text-xs" />
            <input id="adm-aq-c3" placeholder="Option D" required class="px-3 py-2 rounded-lg border border-slate-300 text-xs" />
            <button type="submit" class="sm:col-span-2 py-2 rounded-lg bg-indigo-600 text-white text-xs font-bold">Add Question to Selected Bank</button>
          </form>
          <div id="adm-questions-list" class="space-y-3"></div>
        </div>
      </div>

      <div id="admin-tab-courses" class="hidden space-y-6">
        <form id="adm-course-form" class="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h2 class="text-sm font-extrabold text-slate-900">Create or Edit Course (CMS)</h2>
            <button id="adm-c-reset-btn" type="button" class="text-xs font-semibold text-indigo-600 hover:underline">+ New Course Form</button>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div><label for="adm-c-id" class="block text-xs font-bold mb-1">Course ID / Slug</label><input id="adm-c-id" required placeholder="e.g. ms-word" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs" /></div>
            <div><label for="adm-c-title" class="block text-xs font-bold mb-1">Course Title</label><input id="adm-c-title" required placeholder="e.g. Microsoft Word Complete Course" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs" /></div>
            <div><label for="adm-c-badge" class="block text-xs font-bold mb-1">Badge Label</label><input id="adm-c-badge" placeholder="e.g. MS Word • Modules &amp; Projects" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs" /></div>
            <div class="sm:col-span-2"><label for="adm-c-subtitle" class="block text-xs font-bold mb-1">Course Subtitle / Description</label><input id="adm-c-subtitle" placeholder="Hindi &amp; English structured modules, video lessons, practical tasks, and PDF certificate." class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs" /></div>
            <div><label for="adm-c-cat" class="block text-xs font-bold mb-1">Category</label><input id="adm-c-cat" value="Computer Course" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs" /></div>
            <div><label for="adm-c-dur" class="block text-xs font-bold mb-1">Duration Label</label><input id="adm-c-dur" value="Self-paced" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs" /></div>
            <div><label for="adm-c-pass" class="block text-xs font-bold mb-1">Pass %</label><input id="adm-c-pass" type="number" min="1" max="100" value="60" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs" /></div>
            <div><label for="adm-c-quiz" class="block text-xs font-bold mb-1">Linked Final Quiz ID</label><input id="adm-c-quiz" placeholder="e.g. ms-word-final" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs" /></div>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div class="flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-700">
              <label class="inline-flex items-center gap-2 cursor-pointer"><input id="adm-c-pub" type="checkbox" class="w-4 h-4 text-indigo-600 rounded" /> Published (visible to students)</label>
              <label class="inline-flex items-center gap-2 cursor-pointer"><input id="adm-c-html" type="checkbox" class="w-4 h-4 text-indigo-600 rounded" /> Enable HTML Live Editor</label>
            </div>
            <button type="submit" class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold">Save Course &amp; Sync to Cloud</button>
          </div>
        </form>

        <div id="adm-courses-list" class="space-y-3"></div>

        <div id="adm-course-studio" class="hidden bg-white rounded-2xl border-2 border-indigo-200 p-5 space-y-5">
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <span class="text-[11px] font-bold uppercase tracking-wider text-indigo-700">Curriculum &amp; YouTube Video Manager</span>
              <h3 id="adm-studio-course-title" class="text-lg font-extrabold text-slate-900">Course Studio</h3>
            </div>
            <button id="adm-studio-sync-btn" type="button" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold">Sync Full Curriculum to Cloud</button>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div class="lg:col-span-4 space-y-4">
              <div class="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5">
                <div class="text-xs font-extrabold uppercase text-slate-700">1. Modules</div>
                <form id="adm-add-module-form" class="flex gap-2">
                  <input id="adm-mod-title-input" required placeholder="New Module Title..." class="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white" />
                  <button type="submit" class="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold">+ Add</button>
                </form>
                <div id="adm-modules-list" class="space-y-1.5"></div>
              </div>

              <div class="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5">
                <div class="flex items-center justify-between">
                  <span class="text-xs font-extrabold uppercase text-slate-700">2. Lessons in Module</span>
                  <button id="adm-new-lesson-btn" type="button" class="px-2.5 py-1 rounded-lg bg-teal-600 text-white text-[11px] font-bold">+ New Lesson</button>
                </div>
                <div id="adm-lessons-list" class="space-y-1.5"></div>
              </div>
            </div>

            <form id="adm-lesson-form" class="lg:col-span-8 rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                <span class="text-xs font-extrabold uppercase text-slate-800">3. Lesson Content &amp; YouTube Video Editor</span>
                <label class="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer"><input id="adm-l-pub" type="checkbox" class="w-4 h-4 text-emerald-600 rounded" /> Lesson Published</label>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div class="sm:col-span-2"><label for="adm-l-title" class="block text-xs font-bold mb-1">Lesson Title</label><input id="adm-l-title" required placeholder="e.g. Lesson 1: What is a Computer?" class="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white" /></div>
                <div><label for="adm-l-short" class="block text-xs font-bold mb-1">Short Label</label><input id="adm-l-short" placeholder="e.g. Intro &amp; IPO" class="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white" /></div>
                <div><label for="adm-l-id" class="block text-xs font-bold mb-1">Lesson ID</label><input id="adm-l-id" required placeholder="e.g. cb-m1-l1" class="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white font-mono" /></div>
                <div><label for="adm-l-day" class="block text-xs font-bold mb-1">Day # (30-Day optional)</label><input id="adm-l-day" type="number" min="1" max="30" placeholder="Optional" class="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white" /></div>
                <div><label for="adm-l-quiz-id" class="block text-xs font-bold mb-1">Linked Quiz ID (optional)</label><input id="adm-l-quiz-id" placeholder="e.g. mock-fundamentals" class="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white font-mono" /></div>
              </div>

              <div class="rounded-xl bg-white border border-indigo-200 p-3.5 space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span class="text-xs font-extrabold text-indigo-800">YouTube Video Attachment (Zero Local Video Uploads)</span>
                  <span id="adm-l-yt-status" class="text-[11px] font-bold text-slate-500">No video linked</span>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div><label for="adm-l-yt-url" class="block text-[11px] font-bold mb-1">YouTube URL or 11-char Video ID</label><input id="adm-l-yt-url" placeholder="https://youtu.be/... or watch?v=..." class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs" /></div>
                  <div><label for="adm-l-yt-dur" class="block text-[11px] font-bold mb-1">Video Duration</label><input id="adm-l-yt-dur" placeholder="e.g. 12 Minutes" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs" /></div>
                  <div><label for="adm-l-yt-title" class="block text-[11px] font-bold mb-1">Video Title</label><input id="adm-l-yt-title" placeholder="Hindi 2D Explainer Title" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs" /></div>
                  <div><label for="adm-l-yt-thumb" class="block text-[11px] font-bold mb-1">Custom Thumbnail URL (optional)</label><input id="adm-l-yt-thumb" placeholder="Auto hqdefault if blank" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs" /></div>
                  <div class="sm:col-span-2"><label for="adm-l-yt-desc" class="block text-[11px] font-bold mb-1">Video Description</label><input id="adm-l-yt-desc" placeholder="Short summary shown under video..." class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs" /></div>
                </div>
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <label class="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer"><input id="adm-l-yt-pub" type="checkbox" checked class="w-4 h-4 text-indigo-600 rounded" /> Publish Video</label>
                  <button id="adm-l-yt-preview-btn" type="button" class="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold">Preview Video ▶</button>
                </div>
                <img id="adm-l-yt-thumb-preview" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==" alt="YouTube thumbnail preview" class="hidden w-56 aspect-video rounded-lg border border-slate-200 object-cover" />
                <div id="adm-l-yt-preview-box" class="hidden aspect-video rounded-xl overflow-hidden bg-slate-900"></div>
              </div>

              <div class="grid grid-cols-1 gap-2.5">
                <div><label for="adm-l-obj" class="block text-xs font-bold mb-1">Learning Objective</label><input id="adm-l-obj" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white" /></div>
                <div><label for="adm-l-intro" class="block text-xs font-bold mb-1">Theory &amp; Topic Introduction (Hindi / English)</label><textarea id="adm-l-intro" rows="3" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"></textarea></div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div><label for="adm-l-steps" class="block text-xs font-bold mb-1">Step-by-Step Guide (one step per line)</label><textarea id="adm-l-steps" rows="3" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"></textarea></div>
                  <div><label for="adm-l-points" class="block text-xs font-bold mb-1">Important Points &amp; Revision (one per line)</label><textarea id="adm-l-points" rows="3" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"></textarea></div>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div><label for="adm-l-example" class="block text-xs font-bold mb-1">Practical Real-Life Example</label><textarea id="adm-l-example" rows="2" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"></textarea></div>
                  <div><label for="adm-l-task" class="block text-xs font-bold mb-1">Practice Task (Hands-On Mini-Task)</label><textarea id="adm-l-task" rows="2" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"></textarea></div>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div><label for="adm-l-notes-url" class="block text-xs font-bold mb-1">Downloadable Notes / PDF URL (optional)</label><input id="adm-l-notes-url" placeholder="https://..." class="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white" /></div>
                  <div><label for="adm-l-practice-url" class="block text-xs font-bold mb-1">Practice File URL (optional)</label><input id="adm-l-practice-url" placeholder="https://..." class="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white" /></div>
                </div>
                <label class="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer"><input id="adm-l-html" type="checkbox" class="w-4 h-4 text-indigo-600 rounded" /> Enable Interactive HTML Sandbox for this lesson</label>
                <div><label for="adm-l-starter-html" class="block text-xs font-bold mb-1">Starter HTML Code (if sandbox enabled)</label><textarea id="adm-l-starter-html" rows="3" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white font-mono"></textarea></div>
                <div><label for="adm-l-pquiz-json" class="block text-xs font-bold mb-1">Quick Practice Questions JSON Array</label><textarea id="adm-l-pquiz-json" rows="3" placeholder='[{"prompt":"...","choices":["A","B","C","D"],"correctIndex":0}]' class="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white font-mono"></textarea></div>
              </div>

              <div class="flex flex-wrap justify-end gap-2">
                <button id="adm-l-delete-btn" type="button" class="px-3.5 py-2 rounded-xl border border-rose-200 text-rose-600 text-xs font-bold">Delete Lesson</button>
                <button type="submit" class="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold">Save Lesson &amp; Sync to Cloud</button>
              </div>
            </form>
          </div>
        </div>
      </div>

      <div id="admin-tab-certificates" class="hidden space-y-4">
        <div class="bg-white rounded-2xl border border-slate-200 p-4">
          <input id="adm-cert-search" type="text" placeholder="Search Certificate ID, student, or course..." class="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm" />
        </div>
        <div class="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
          <table class="w-full text-left border-collapse text-sm">
            <thead><tr class="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600 uppercase"><th class="py-3 px-4">Certificate ID</th><th class="py-3 px-4">Student</th><th class="py-3 px-4">Course</th><th class="py-3 px-4">Score</th><th class="py-3 px-4">Status</th><th class="py-3 px-4 text-right">Actions</th></tr></thead>
            <tbody id="adm-certs-tbody" class="divide-y divide-slate-100"></tbody>
          </table>
        </div>
      </div>

      <div id="admin-tab-settings" class="hidden max-w-2xl bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
        <form id="adm-settings-form" class="space-y-4">
          <div><label for="adm-set-site-url" class="block text-xs font-bold mb-1">Canonical Site URL (SITE_URL)</label><input id="adm-set-site-url" type="url" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" /></div>
          <div><label for="adm-set-center-name" class="block text-xs font-bold mb-1">Platform Title</label><input id="adm-set-center-name" type="text" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" /></div>
          <div><label for="adm-set-subtitle" class="block text-xs font-bold mb-1">Subtitle</label><input id="adm-set-subtitle" type="text" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" /></div>
          <div class="grid grid-cols-2 gap-3">
            <div><label for="adm-set-timer" class="block text-xs font-bold mb-1">Default Timer (Min)</label><input id="adm-set-timer" type="number" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" /></div>
            <div><label for="adm-set-pass" class="block text-xs font-bold mb-1">Default Pass %</label><input id="adm-set-pass" type="number" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" /></div>
          </div>
          <div><label for="adm-set-supa-url" class="block text-xs font-bold mb-1">Supabase URL</label><input id="adm-set-supa-url" type="url" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" /></div>
          <div><label for="adm-set-supa-anon" class="block text-xs font-bold mb-1">Supabase Publishable Key (Anon)</label><input id="adm-set-supa-anon" type="text" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" /></div>
          <button type="submit" class="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-bold">Save Settings</button>
        </form>
      </div>
    </section>

    <div id="adm-student-modal" class="hidden fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div class="bg-white rounded-2xl max-w-xl w-full max-h-[85vh] overflow-y-auto p-6 shadow-xl">
        <div class="flex items-start justify-between gap-3 border-b border-slate-100 pb-3 mb-4">
          <div>
            <h3 id="adm-stu-modal-title" class="text-lg font-extrabold text-slate-900">Student Profile</h3>
            <p id="adm-stu-modal-meta" class="text-xs text-slate-500"></p>
          </div>
          <button id="adm-stu-modal-close" type="button" class="px-3 py-1 rounded-lg border border-slate-200 text-xs font-semibold">Close</button>
        </div>
        <div id="adm-stu-modal-body"></div>
      </div>
    </div>`,
    },
  ];
}
