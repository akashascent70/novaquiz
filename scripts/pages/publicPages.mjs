export function getPublicPages(siteUrl) {
  return [
    {
      relPath: 'index.html',
      rootPrefix: './',
      title: 'QuizSthal — Learn. Practice. Achieve. | Free Educational Platform',
      description: 'QuizSthal is a 100% free, ultra-lightweight educational platform featuring structured roadmap learning paths, 30 Days Computer Challenge, Complete MS Office Course, Student Quizzes, and QR-verified PDF certificates.',
      activeNav: '',
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'EducationalOrganization',
            name: 'QuizSthal',
            url: `${siteUrl}/`,
            description: 'Free lightweight Hindi & English educational platform with structured learning roadmaps, quizzes, and verifiable certificates.',
          },
          {
            '@type': 'WebSite',
            name: 'QuizSthal',
            alternateName: 'QuizSthal — Learn. Practice. Achieve.',
            url: `${siteUrl}/`,
            inLanguage: ['en', 'hi'],
          },
        ],
      },
      contentHtml: `
    <section class="bg-gradient-to-br from-indigo-700 via-indigo-600 to-teal-700 rounded-3xl p-6 sm:p-10 text-white shadow-sm mb-8">
      <div class="max-w-3xl space-y-4">
        <span class="inline-block px-3 py-1 rounded-full bg-white/15 text-amber-200 text-xs font-bold uppercase tracking-wider">100% Free • Fast &amp; Lightweight • Hindi &amp; English</span>
        <h1 class="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">QuizSthal — Learn. Practice. Achieve.</h1>
        <p class="text-indigo-100 text-sm sm:text-base leading-relaxed">
          Master essential computer skills, MS Office, and vocational assessments through clean step-by-step roadmaps, a structured 30 Days Computer Challenge, timed Student Quizzes, and downloadable QR-verified PDF certificates.
        </p>
        <div class="flex flex-wrap items-center gap-3 pt-2">
          <a href="./learn/" class="px-5 py-3 rounded-xl bg-white text-indigo-800 hover:bg-indigo-50 font-extrabold text-sm shadow-xs">Explore Learning Paths →</a>
          <a href="./quiz/" class="px-5 py-3 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-extrabold text-sm shadow-xs">Start Student Quiz →</a>
          <a href="./auth/?mode=register" class="px-4 py-3 rounded-xl border border-white/30 hover:bg-white/10 text-white font-semibold text-sm">Free Student Registration</a>
        </div>
      </div>
    </section>

    <section class="grid grid-cols-1 md:grid-cols-2 gap-6 mb-10">
      <article class="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col justify-between gap-4">
        <div>
          <span class="inline-block px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold mb-2">Primary Section 1</span>
          <h2 class="text-xl sm:text-2xl font-extrabold text-slate-900 mb-2">Student Quiz</h2>
          <p class="text-sm text-slate-600 leading-relaxed">
            Practice IT Skills, Soft Skills, Tailoring, Computer Fundamentals Mock Tests, and Course Final Assessments with live timer, question palette, mark-for-review, auto-resume, server-side scoring, and instant review.
          </p>
        </div>
        <div class="flex flex-wrap gap-2 pt-2">
          <a href="./quiz/?quiz=it" class="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-indigo-50 text-xs font-semibold text-slate-800">IT Skills Quiz</a>
          <a href="./quiz/?quiz=soft" class="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-indigo-50 text-xs font-semibold text-slate-800">Soft Skills Quiz</a>
          <a href="./quiz/?quiz=tailoring" class="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-indigo-50 text-xs font-semibold text-slate-800">Tailoring Quiz</a>
          <a href="./quiz/" class="ml-auto px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold">Open Student Quiz →</a>
        </div>
      </article>

      <article class="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col justify-between gap-4">
        <div>
          <span class="inline-block px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-700 text-xs font-bold mb-2">Primary Section 2</span>
          <h2 class="text-xl sm:text-2xl font-extrabold text-slate-900 mb-2">Learning Path</h2>
          <p class="text-sm text-slate-600 leading-relaxed">
            Simple Hindi/Hinglish roadmap courses with real-life examples, shortcut tables, mini-tasks, practice checks, and verifiable completion certificates — built to load fast even on slow connections.
          </p>
        </div>
        <div class="flex flex-wrap gap-2 pt-2">
          <a href="./learn/30-days-challenge/" class="px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-xs font-semibold text-amber-900">30 Days Challenge</a>
          <a href="./learn/computer-basics/" class="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-teal-50 text-xs font-semibold text-slate-800">Computer Basics</a>
          <a href="./learn/ms-office/" class="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-teal-50 text-xs font-semibold text-slate-800">MS Office</a>
          <a href="./learn/" class="ml-auto px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold">Open Learning Path →</a>
        </div>
      </article>
    </section>

    <section class="mb-10">
      <h2 class="text-xl sm:text-2xl font-extrabold text-slate-900 mb-4">Featured Structured Roadmaps</h2>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-5">
        <article class="bg-white rounded-2xl border-2 border-indigo-200 p-5 shadow-xs flex flex-col justify-between">
          <div>
            <span class="inline-block px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[11px] font-bold mb-2">Flagship Track • 30 Days</span>
            <h3 class="text-lg font-extrabold text-slate-900 mb-1.5">30 Days Computer Challenge</h3>
            <p class="text-xs sm:text-sm text-slate-600 leading-relaxed mb-4">Week-by-week guided challenge from zero computer basics to Windows, Internet safety, and MS Office with anti-cheat daily locks.</p>
          </div>
          <a href="./learn/30-days-challenge/" class="inline-flex justify-center py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold">Start Day 1 →</a>
        </article>

        <article class="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
          <div>
            <span class="inline-block px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-800 text-[11px] font-bold mb-2">7 Modules • Foundation</span>
            <h3 class="text-lg font-extrabold text-slate-900 mb-1.5">Computer Basics: Zero to Hero</h3>
            <p class="text-xs sm:text-sm text-slate-600 leading-relaxed mb-4">Hardware, OS, Files &amp; ZIP, Typing &amp; Shortcuts, Internet Safety, Printing, Troubleshooting, and Final Certification.</p>
          </div>
          <a href="./learn/computer-basics/" class="inline-flex justify-center py-2.5 px-4 rounded-xl border border-indigo-200 text-indigo-700 hover:bg-indigo-50 text-xs font-bold">View 7-Module Roadmap →</a>
        </article>

        <article class="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
          <div>
            <span class="inline-block px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-800 text-[11px] font-bold mb-2">Word • Excel • PowerPoint</span>
            <h3 class="text-lg font-extrabold text-slate-900 mb-1.5">Complete MS Office Course</h3>
            <p class="text-xs sm:text-sm text-slate-600 leading-relaxed mb-4">Resume, Official Letters, Mail Merge, Excel SUM/IF/VLOOKUP/Pivot Tables, Marksheet &amp; Expense projects, and PowerPoint.</p>
          </div>
          <a href="./learn/ms-office/" class="inline-flex justify-center py-2.5 px-4 rounded-xl border border-indigo-200 text-indigo-700 hover:bg-indigo-50 text-xs font-bold">Open MS Office Path →</a>
        </article>
      </div>
    </section>

    <section class="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-wrap items-center justify-between gap-4">
      <div>
        <h2 class="text-lg font-extrabold text-slate-900">Verify a QuizSthal Certificate</h2>
        <p class="text-xs sm:text-sm text-slate-600 mt-0.5">Scan the certificate QR code or enter any Certificate ID (e.g. QS-2026-000101) to check authenticity instantly.</p>
      </div>
      <a href="./verify/" class="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold">Verify Certificate →</a>
    </section>`,
    },
    {
      relPath: 'about/index.html',
      rootPrefix: '../',
      title: 'About QuizSthal — Learn. Practice. Achieve.',
      description: 'Learn about QuizSthal, our 100% free lightweight educational mission, Hindi & Hinglish roadmaps, and public certificate verification.',
      contentHtml: `
    <section class="max-w-3xl mx-auto bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-4">
      <h1 class="text-2xl sm:text-3xl font-extrabold text-slate-900">About QuizSthal</h1>
      <p class="text-sm sm:text-base text-slate-600 leading-relaxed">
        <strong>QuizSthal</strong> (<em>Learn. Practice. Achieve.</em>) is a 100% free, ultra-lightweight educational platform created to help beginners master Computer Fundamentals, Windows File Management, Internet Safety, MS Office (Word, Excel, PowerPoint), Soft Skills, and Vocational Assessments in clear, practical Hindi &amp; Hinglish.
      </p>
      <p class="text-sm sm:text-base text-slate-600 leading-relaxed">
        Designed to run smoothly even on low-end computers and slower mobile networks, QuizSthal avoids heavy videos and clutter — focusing instead on step-by-step roadmaps, memorable real-life examples, hands-on mini-tasks, and verifiable skill completion certificates.
      </p>
      <div class="pt-2 flex flex-wrap gap-3">
        <a href="../learn/" class="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold">Explore Learning Paths</a>
        <a href="../quiz/" class="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold">Take Student Quiz</a>
      </div>
    </section>`,
    },
    {
      relPath: 'contact/index.html',
      rootPrefix: '../',
      title: 'Contact QuizSthal Support',
      description: 'Contact the QuizSthal team for student support, quiz feedback, or certificate verification queries.',
      contentHtml: `
    <section class="max-w-3xl mx-auto bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-4">
      <h1 class="text-2xl sm:text-3xl font-extrabold text-slate-900">Contact QuizSthal</h1>
      <p class="text-sm text-slate-600 leading-relaxed">Need help with your student account, quiz records, or certificate verification?</p>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 text-sm">
        <div class="p-4 rounded-xl bg-slate-50 border border-slate-200">
          <div class="font-bold text-slate-900 mb-1">Student &amp; Platform Support</div>
          <p class="text-slate-600 text-xs">Email: <a href="mailto:akashascent70@gmail.com" class="text-indigo-600 font-semibold hover:underline">akashascent70@gmail.com</a></p>
        </div>
        <div class="p-4 rounded-xl bg-slate-50 border border-slate-200">
          <div class="font-bold text-slate-900 mb-1">Certificate Verification</div>
          <p class="text-slate-600 text-xs">Use the <a href="../verify/" class="text-indigo-600 font-semibold hover:underline">Public Verification Registry</a> with any QS Certificate ID.</p>
        </div>
      </div>
    </section>`,
    },
    {
      relPath: 'privacy/index.html',
      rootPrefix: '../',
      title: 'Privacy Policy | QuizSthal',
      description: 'QuizSthal Privacy Policy explaining how student names, emails, mobile numbers, quiz progress, and public verification records are protected.',
      contentHtml: `
    <section class="max-w-3xl mx-auto bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-4 text-sm text-slate-600 leading-relaxed">
      <h1 class="text-2xl sm:text-3xl font-extrabold text-slate-900">Privacy Policy</h1>
      <p>QuizSthal respects student privacy and collects only the minimum details needed to save learning progress, calculate quiz scores, and verify issued certificates.</p>
      <ul class="list-disc pl-5 space-y-2">
        <li><strong>Student Data:</strong> Name, email address, and 10-digit mobile number are kept strictly private using Row Level Security (RLS). Students can view only their own records.</li>
        <li><strong>Public Certificate Verification:</strong> Scanning a QR code or searching a Certificate ID displays ONLY the Certificate ID, Student Name, Course Name, Issue Date, Score/Grade, and Status (Valid/Revoked). Email addresses, phone numbers, and personal contact info are never exposed publicly.</li>
        <li><strong>Local Offline Storage:</strong> Progress may also be cached in your browser's local storage for instant auto-resume during network interruptions.</li>
      </ul>
    </section>`,
    },
    {
      relPath: 'terms/index.html',
      rootPrefix: '../',
      title: 'Terms & Conditions | QuizSthal',
      description: 'Terms & Conditions and Certificate Compliance Disclaimer for QuizSthal.',
      contentHtml: `
    <section class="max-w-3xl mx-auto bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-4 text-sm text-slate-600 leading-relaxed">
      <h1 class="text-2xl sm:text-3xl font-extrabold text-slate-900">Terms &amp; Conditions</h1>
      <ul class="list-disc pl-5 space-y-2">
        <li><strong>100% Free Access:</strong> All learning paths, quizzes, and PDF certificates on QuizSthal are offered free of cost.</li>
        <li><strong>Certificate Nature &amp; Legal Disclaimer:</strong> Every certificate issued by QuizSthal is a <em>QuizSthal Course Completion Certificate</em> certifying completion of online lessons and practice assessments on QuizSthal. QuizSthal makes no claim of Government recognition, University affiliation, AICTE, UGC, or NSDC accreditation.</li>
        <li><strong>Fair Use &amp; Revocation:</strong> Attempting to bypass lesson progression or automate fake submissions may result in account suspension or certificate revocation, reflected publicly on the verification page.</li>
      </ul>
    </section>`,
    },
    {
      relPath: 'it-skills-quiz/index.html',
      rootPrefix: '../',
      title: 'IT Skills & Computer Knowledge Quiz | QuizSthal',
      description: 'Practice bilingual English & Hindi IT Skills and Computer Fundamentals questions on QuizSthal with instant scoring and certificates.',
      activeNav: 'quiz',
      contentHtml: `
    <section class="max-w-4xl mx-auto bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-4">
      <span class="inline-block px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold">Student Quiz Category</span>
      <h1 class="text-2xl sm:text-3xl font-extrabold text-slate-900">IT Skills &amp; Computer Knowledge Quiz</h1>
      <p class="text-sm text-slate-600">Covers Computer Fundamentals, Keyboard Shortcuts, MS Office, Hardware &amp; Software, and Internet &amp; Email in simple Hindi &amp; English.</p>
      <div class="flex flex-wrap gap-3 pt-2">
        <a href="../quiz/?quiz=it" class="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold">Launch IT Skills Quiz →</a>
        <a href="../learn/computer-basics/" class="px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold">Study Computer Basics Roadmap</a>
      </div>
    </section>`,
    },
    {
      relPath: 'soft-skills-quiz/index.html',
      rootPrefix: '../',
      title: 'Soft Skills & Workplace Quiz | QuizSthal',
      description: '100 bilingual questions on workplace communication, etiquette, teamwork, time management, and interview readiness on QuizSthal.',
      activeNav: 'quiz',
      contentHtml: `
    <section class="max-w-4xl mx-auto bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-4">
      <span class="inline-block px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-bold">Student Quiz Category</span>
      <h1 class="text-2xl sm:text-3xl font-extrabold text-slate-900">Soft Skills &amp; Workplace Readiness Quiz</h1>
      <p class="text-sm text-slate-600">Test your communication basics, active listening, teamwork, time management, and interview skills in bilingual Hindi &amp; English.</p>
      <div class="flex flex-wrap gap-3 pt-2">
        <a href="../quiz/?quiz=soft" class="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold">Launch Soft Skills Quiz →</a>
        <a href="../learn/other-courses/" class="px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold">Open Soft Skills Study Notes</a>
      </div>
    </section>`,
    },
    {
      relPath: 'sample-tailoring-quiz/index.html',
      rootPrefix: '../',
      title: 'Tailoring & Garment Craft Quiz | QuizSthal',
      description: '100 bilingual questions covering body measurements, sewing machine basics, stitching, fabric patterns, and safety on QuizSthal.',
      activeNav: 'quiz',
      contentHtml: `
    <section class="max-w-4xl mx-auto bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-4">
      <span class="inline-block px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold">Vocational Quiz Category</span>
      <h1 class="text-2xl sm:text-3xl font-extrabold text-slate-900">Tailoring &amp; Garment Craft Quiz</h1>
      <p class="text-sm text-slate-600">Covers inch tape measurements, tailor's chalk, sewing machine operation, stitches, fabric patterns, and workshop safety.</p>
      <div class="flex flex-wrap gap-3 pt-2">
        <a href="../quiz/?quiz=tailoring" class="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold">Launch Tailoring Quiz →</a>
        <a href="../learn/other-courses/" class="px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold">Open Tailoring Study Notes</a>
      </div>
    </section>`,
    },
    {
      relPath: 'study-guide/index.html',
      rootPrefix: '../',
      title: 'Computer Fundamentals Study Guide | QuizSthal',
      description: 'Quick revision cheat sheet for Memory Units, Shortcuts, Hardware/Software, and MS Office on QuizSthal.',
      activeNav: 'learn',
      contentHtml: `
    <section class="max-w-4xl mx-auto bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-5">
      <h1 class="text-2xl sm:text-3xl font-extrabold text-slate-900">Computer Fundamentals Quick Study Guide</h1>
      <p class="text-sm text-slate-600">Prefer interactive step-by-step roadmaps with practical examples and quizzes? Open <a href="../learn/computer-basics/" class="text-indigo-600 font-bold hover:underline">Computer Basics: Zero to Hero →</a></p>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm">
        <div class="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
          <h2 class="font-bold text-slate-900">Memory Units</h2>
          <p>Bit (0/1) • 1 Byte = 8 Bits • 1 KB = 1024 Bytes • 1 MB = 1024 KB • 1 GB = 1024 MB</p>
        </div>
        <div class="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
          <h2 class="font-bold text-slate-900">Top Shortcuts</h2>
          <p>Ctrl+C/V/X (Copy/Paste/Cut) • Ctrl+Z/Y (Undo/Redo) • Ctrl+S (Save) • F2 (Rename) • F5 (Refresh / Slide Show)</p>
        </div>
      </div>
      <a href="../learn/" class="inline-flex px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-bold">Explore All Learning Paths →</a>
    </section>`,
    },
    {
      relPath: '404.html',
      rootPrefix: '/',
      title: 'Page Not Found (404) | QuizSthal',
      description: 'The requested QuizSthal page could not be found. Continue to Student Quiz, Learning Path, or Certificate Verification.',
      robots: 'noindex, follow',
      contentHtml: `
    <section class="max-w-lg mx-auto bg-white rounded-2xl border border-slate-200 p-8 text-center shadow-xs space-y-4 my-8">
      <span class="inline-block px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold">Error 404</span>
      <h1 class="text-2xl sm:text-3xl font-extrabold text-slate-900">Page Not Found</h1>
      <p class="text-sm text-slate-600">Sorry, the page you requested does not exist on QuizSthal. Use the links below to get back on track.</p>
      <div class="flex flex-wrap justify-center gap-2 pt-2">
        <a href="/" class="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold">QuizSthal Home</a>
        <a href="/quiz/" class="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold">Student Quiz</a>
        <a href="/learn/" class="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold">Learning Path</a>
      </div>
    </section>`,
    },
  ];
}
