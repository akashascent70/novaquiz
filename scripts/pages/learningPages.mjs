function renderRoadmapShell({ courseId, jsonPath, badge, title, subtitle }) {
  return `
    <div id="rm-course-root" data-course-id="${courseId}" data-course-json="${jsonPath}" class="space-y-6">
      <section class="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div class="max-w-2xl">
            <span class="inline-block px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold mb-2">${badge}</span>
            <h1 id="rm-course-title" class="text-2xl sm:text-3xl font-extrabold text-slate-900">${title}</h1>
            <p id="rm-course-subtitle" class="text-sm text-slate-600 mt-1">${subtitle}</p>
          </div>
          <button id="rm-resume-btn" type="button" class="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shrink-0">Resume Learning →</button>
        </div>

        <div class="space-y-1.5">
          <div class="flex items-center justify-between text-xs font-bold text-slate-700">
            <span>Roadmap Progress</span>
            <span id="rm-progress-text">0 / 0 Completed (0%)</span>
          </div>
          <div class="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
            <div id="rm-progress-bar" class="h-full bg-emerald-600 rounded-full transition-all" style="width:0%"></div>
          </div>
        </div>
      </section>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside class="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div class="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 class="text-sm font-extrabold uppercase tracking-wider text-slate-800">Learning Roadmap</h2>
            <span class="text-[11px] text-slate-500 font-medium">Static Step-by-Step Path</span>
          </div>
          <div id="rm-roadmap-tree" class="space-y-4">
            <p class="text-sm text-slate-500">Loading roadmap nodes...</p>
          </div>

          <div class="rounded-xl bg-slate-900 text-white p-4 space-y-3 mt-4">
            <div class="text-xs font-bold uppercase tracking-wider text-amber-300">Final Assessment &amp; Certificate</div>
            <p id="rm-cert-hint" class="text-xs text-slate-300 leading-relaxed">Complete required lessons and pass the final exam to unlock your QuizSthal PDF Certificate.</p>
            <div class="flex flex-wrap gap-2">
              <a id="rm-final-quiz-link" href="../../quiz/" class="px-3.5 py-2 rounded-lg bg-white text-slate-900 hover:bg-slate-100 text-xs font-bold">Take Final Exam →</a>
              <button id="rm-claim-cert-btn" type="button" disabled class="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-700 disabled:text-slate-400 text-white text-xs font-bold">Claim PDF Certificate</button>
            </div>
          </div>
        </aside>

        <section id="rm-lesson-reader" class="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 sm:p-7 shadow-xs">
          <p class="text-sm text-slate-500">Select any unlocked topic node on the roadmap to start reading.</p>
        </section>
      </div>
    </div>`;
}

export function getLearningPages(siteUrl) {
  return [
    {
      relPath: 'learn/index.html',
      rootPrefix: '../',
      title: 'Learning Path — Structured Computer & MS Office Roadmaps | QuizSthal',
      description: 'Explore QuizSthal structured learning paths in simple Hindi & Hinglish: Computer Basics (Zero to Hero), 30 Days Computer Challenge, Complete MS Office Course, and Vocational Tracks.',
      activeNav: 'learn',
      extraScripts: ['assets/js/quizsthal-roadmap.js'],
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'QuizSthal Learning Paths',
        url: `${siteUrl}/learn/`,
      },
      contentHtml: `
    <section class="mb-7">
      <span class="inline-block px-3 py-1 rounded-full bg-teal-50 text-teal-800 text-xs font-bold mb-2">Structured Learning Paths</span>
      <h1 class="text-2xl sm:text-4xl font-extrabold text-slate-900">Step-by-Step Computer &amp; Office Roadmaps</h1>
      <p class="text-sm sm:text-base text-slate-600 mt-2 max-w-3xl">
        Har course simple Hindi/Hinglish mein practical real-life examples, shortcut tables, mini-tasks aur short MCQs ke saath design kiya gaya hai — zero video lag, zero distractions.
      </p>
    </section>

    <section class="grid grid-cols-1 md:grid-cols-2 gap-6">
      <article class="bg-white rounded-2xl border-2 border-indigo-200 p-6 shadow-xs flex flex-col justify-between gap-4">
        <div>
          <span class="inline-block px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-xs font-bold mb-2">Flagship • 30 Days</span>
          <h2 class="text-xl font-extrabold text-slate-900">30 Days Computer Challenge</h2>
          <p class="text-sm text-slate-600 mt-2 leading-relaxed">
            Week 1 Fundamentals → Week 2 Windows &amp; Files → Week 3 Internet &amp; Safety → Week 4 MS Office Intro &amp; Final Exam. Anti-cheat sequential unlock ke saath.
          </p>
        </div>
        <a href="./30-days-challenge/" class="inline-flex justify-center py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold">Open 30-Day Challenge Roadmap →</a>
      </article>

      <article class="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col justify-between gap-4">
        <div>
          <span class="inline-block px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-800 text-xs font-bold mb-2">7 Modules • 18 Lessons</span>
          <h2 class="text-xl font-extrabold text-slate-900">Computer Basics: Zero to Hero</h2>
          <p class="text-sm text-slate-600 mt-2 leading-relaxed">
            M1 Intro to Computers, M2 Operating System, M3 Files &amp; ZIP, M4 Typing &amp; Shortcuts, M5 Internet &amp; Digital Safety, M6 Printing &amp; Troubleshooting, M7 Final Assessment.
          </p>
        </div>
        <a href="./computer-basics/" class="inline-flex justify-center py-2.5 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold">Open Computer Basics Roadmap →</a>
      </article>

      <article class="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col justify-between gap-4">
        <div>
          <span class="inline-block px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-800 text-xs font-bold mb-2">Word • Excel • PowerPoint</span>
          <h2 class="text-xl font-extrabold text-slate-900">Complete MS Office Course</h2>
          <p class="text-sm text-slate-600 mt-2 leading-relaxed">
            In-depth &amp; practical: Resume/Letters/Mail Merge (Word), SUM/AVERAGE/IF/VLOOKUP/Pivot Tables/Marksheet (Excel), aur Presentation Design (PowerPoint).
          </p>
        </div>
        <a href="./ms-office/" class="inline-flex justify-center py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold">Open MS Office Roadmap →</a>
      </article>

      <article class="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col justify-between gap-4">
        <div>
          <span class="inline-block px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-bold mb-2">Vocational &amp; Digital Tracks</span>
          <h2 class="text-xl font-extrabold text-slate-900">Other Existing Courses &amp; Tracks</h2>
          <p class="text-sm text-slate-600 mt-2 leading-relaxed">
            IT Skills Primer, Soft Skills &amp; Interview Readiness, Tailoring &amp; Garment Craft, Typing Speed Drills, aur Digital Literacy / UPI Safety.
          </p>
        </div>
        <a href="./other-courses/" class="inline-flex justify-center py-2.5 px-4 rounded-xl border border-slate-300 text-slate-800 hover:bg-slate-50 text-sm font-bold">Open Skill Tracks →</a>
      </article>
    </section>

    <section id="learn-dynamic-section" class="hidden mt-8 space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-xl font-extrabold text-slate-900">Course Catalog</h2>
        <span class="text-xs font-semibold text-teal-700">Published Video &amp; Roadmap Courses</span>
      </div>
      <div id="learn-dynamic-courses" class="grid grid-cols-1 md:grid-cols-2 gap-6"></div>
    </section>`,
    },
    {
      relPath: 'learn/computer-basics/index.html',
      rootPrefix: '../../',
      title: 'Computer Basics: Zero to Hero (7 Modules) | QuizSthal',
      description: 'Learn Computer Basics from zero in simple Hindi & Hinglish across 7 structured modules with practical examples, mini-tasks, and verifiable PDF certificate.',
      activeNav: 'learn',
      extraScripts: ['assets/js/quizsthal-certificate.js', 'assets/js/quizsthal-roadmap.js'],
      contentHtml: renderRoadmapShell({
        courseId: 'computer-basics',
        jsonPath: 'assets/data/courses/computer-basics.json',
        badge: '7-Module Foundation Path',
        title: 'Computer Basics: Zero to Hero',
        subtitle: 'Simple Hindi & Hinglish step-by-step computer literacy course with practical examples & certification.',
      }),
    },
    {
      relPath: 'learn/30-days-challenge/index.html',
      rootPrefix: '../../',
      title: '30 Days Computer Challenge — Flagship Roadmap | QuizSthal',
      description: 'Join the 30 Days Computer Challenge on QuizSthal: daily lessons, real-life tasks, weekly assessments, Day 30 Final Exam, and verified PDF certificate.',
      activeNav: 'learn',
      extraScripts: ['assets/js/quizsthal-certificate.js', 'assets/js/quizsthal-roadmap.js'],
      contentHtml: renderRoadmapShell({
        courseId: '30-days-challenge',
        jsonPath: 'assets/data/courses/challenge-30.json',
        badge: 'Flagship Track • Days 1–30',
        title: '30 Days Computer Challenge',
        subtitle: 'Complete each day sequentially (lessons + mini-task + quiz) to unlock the next day and earn your 30-Day Challenge Certificate.',
      }),
    },
    {
      relPath: 'learn/ms-office/index.html',
      rootPrefix: '../../',
      title: 'Complete MS Office Course (Word, Excel & PowerPoint) | QuizSthal',
      description: 'Master MS Word, MS Excel (SUM, IF, VLOOKUP/XLOOKUP, Pivot Tables, Charts), and MS PowerPoint with practical office projects and PDF certificate.',
      activeNav: 'learn',
      extraScripts: ['assets/js/quizsthal-certificate.js', 'assets/js/quizsthal-roadmap.js'],
      contentHtml: renderRoadmapShell({
        courseId: 'ms-office',
        jsonPath: 'assets/data/courses/ms-office.json',
        badge: 'MS Word • MS Excel • MS PowerPoint',
        title: 'Complete MS Office Course',
        subtitle: 'Hands-on office mastery: Resumes, Mail Merge, Marksheets, Attendance Sheets, Lookup/Pivot Tables & Presentations.',
      }),
    },
    {
      relPath: 'learn/other-courses/index.html',
      rootPrefix: '../../',
      title: 'IT Skills, Soft Skills, Tailoring & Typing Courses | QuizSthal',
      description: 'Study practical bilingual modules for IT Skills, Soft Skills, Tailoring, Typing Mastery, and Digital Literacy on QuizSthal.',
      activeNav: 'learn',
      extraScripts: ['assets/js/quizsthal-certificate.js', 'assets/js/quizsthal-roadmap.js'],
      contentHtml: renderRoadmapShell({
        courseId: 'other-courses',
        jsonPath: 'assets/data/courses/other-tracks.json',
        badge: 'Skill & Vocational Tracks',
        title: 'Other Skill Tracks & Foundations',
        subtitle: 'IT Skills, Soft Skills, Tailoring, Typing & Internet Digital Literacy linked directly to practice assessments.',
      }),
    },
    {
      relPath: 'learn/course/index.html',
      rootPrefix: '../../',
      title: 'Course Roadmap & Video Lessons | QuizSthal',
      description: 'Watch lazy-loaded Hindi 2D explainer YouTube lessons, read structured theory, practice real tasks, run HTML code exercises, and earn verified QuizSthal certificates.',
      activeNav: 'learn',
      extraScripts: ['assets/js/quizsthal-certificate.js', 'assets/js/quizsthal-roadmap.js'],
      contentHtml: renderRoadmapShell({
        courseId: 'dynamic',
        jsonPath: '',
        badge: 'QuizSthal Course',
        title: 'Loading Course...',
        subtitle: 'Loading course modules, video lessons, theory notes, practical tasks, and final assessment.',
      }),
    },
  ];
}
