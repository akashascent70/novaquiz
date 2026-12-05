export function renderPage({
  siteUrl,
  relPath,
  rootPrefix,
  title,
  description,
  robots = 'index, follow, max-snippet:-1, max-image-preview:large',
  activeNav = '',
  jsonLd = null,
  extraScripts = [],
  contentHtml,
}) {
  const cleanSiteUrl = String(siteUrl || 'https://quizsthal.pages.dev').replace(/\/+$/, '');
  const cleanRel = relPath === 'index.html' ? '' : relPath.replace(/index\.html$/, '');
  const canonicalUrl = `${cleanSiteUrl}/${cleanRel}`;
  const ogImg = `${cleanSiteUrl}/assets/img/og-quizsthal.png`;
  const r = rootPrefix;

  const navBtnCls = (key) =>
    activeNav === key
      ? 'px-3.5 py-2 rounded-xl text-sm font-bold bg-indigo-600 text-white shadow-xs'
      : 'px-3.5 py-2 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-100 border border-slate-200 transition-colors';

  const scriptTags = [
    'assets/js/quizsthal-config.js',
    'assets/js/quizsthal-core.js',
    'assets/js/quizsthal-supabase.js',
    'assets/js/quizsthal-shell.js',
    ...extraScripts,
  ]
    .map((src) => `  <script defer src="${r}${src}"></script>`)
    .join('\n');

  const ldBlock = jsonLd
    ? `  <script type="application/ld+json">\n${JSON.stringify(jsonLd, null, 2)}\n  </script>\n`
    : '';

  return `<!DOCTYPE html>
<html lang="en-IN" data-root-prefix="${r}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="theme-color" content="#4f46e5" />
  <title>${title}</title>
  <meta name="description" content="${description}" />
  <meta name="robots" content="${robots}" />
  <link rel="canonical" href="${canonicalUrl}" />
  <link rel="icon" type="image/svg+xml" href="${r}favicon.svg" />
  <link rel="manifest" href="${r}site.webmanifest" />

  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="QuizSthal" />
  <meta property="og:title" content="${title}" />
  <meta property="og:description" content="${description}" />
  <meta property="og:url" content="${canonicalUrl}" />
  <meta property="og:image" content="${ogImg}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${title}" />
  <meta name="twitter:description" content="${description}" />
  <meta name="twitter:image" content="${ogImg}" />

  <link rel="stylesheet" href="${r}assets/css/quizsthal.css" />
${ldBlock}${scriptTags}
</head>
<body class="min-h-screen flex flex-col bg-slate-50 text-slate-900">
  <header class="bg-white border-b border-slate-200 sticky top-0 z-30">
    <div class="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
      <a href="${r}" class="flex items-center gap-2 shrink-0" aria-label="QuizSthal Home">
        <img src="${r}assets/img/quizsthal-logo.svg" alt="QuizSthal — Learn. Practice. Achieve." width="185" height="38" class="h-9 w-auto" />
      </a>

      <!-- Primary Student Learning Navigation: Strictly TWO Primary Sections -->
      <nav aria-label="Main navigation" class="hidden md:flex items-center gap-2">
        <a href="${r}quiz/" class="${navBtnCls('quiz')}">Student Quiz</a>
        <a href="${r}learn/" class="${navBtnCls('learn')}">Learning Path</a>
      </nav>

      <div class="flex items-center gap-2 shrink-0">
        <div id="qs-header-guest-actions" class="hidden sm:flex items-center gap-2">
          <a href="${r}auth/" class="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-100 border border-slate-200">Login</a>
          <a href="${r}auth/?mode=register" class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white">Register</a>
        </div>

        <div id="qs-header-student-pill" class="hidden items-center gap-2 pl-2 pr-1.5 py-1 rounded-full bg-indigo-50 border border-indigo-200">
          <span id="qs-header-student-avatar" class="w-6 h-6 rounded-full bg-indigo-600 text-white text-[11px] font-bold flex items-center justify-center">QS</span>
          <a href="${r}dashboard/" id="qs-header-student-name" class="text-xs font-bold text-slate-900 max-w-[110px] truncate hover:underline">Student</a>
          <a href="${r}dashboard/" class="px-2 py-1 rounded-full bg-white text-indigo-700 border border-indigo-200 text-[11px] font-semibold">Dashboard</a>
          <button id="qs-header-logout-btn" type="button" class="px-2 py-1 rounded-full bg-white text-rose-600 border border-rose-200 text-[11px] font-semibold hover:bg-rose-50">Logout</button>
        </div>

        <button id="qs-mobile-menu-btn" type="button" aria-expanded="false" aria-controls="qs-mobile-menu" aria-label="Toggle navigation menu" class="md:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100">
          <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
        </button>
      </div>
    </div>

    <div id="qs-mobile-menu" class="hidden md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-2">
      <div class="grid grid-cols-2 gap-2">
        <a href="${r}quiz/" class="px-3 py-2 rounded-lg text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 text-center">Student Quiz</a>
        <a href="${r}learn/" class="px-3 py-2 rounded-lg text-xs font-bold bg-teal-50 text-teal-700 border border-teal-200 text-center">Learning Path</a>
      </div>
      <div id="qs-mobile-guest-actions" class="grid grid-cols-2 gap-2">
        <a href="${r}auth/" class="px-3 py-2 rounded-lg text-xs font-semibold bg-slate-100 text-slate-800 text-center">Login</a>
        <a href="${r}auth/?mode=register" class="px-3 py-2 rounded-lg text-xs font-semibold bg-indigo-600 text-white text-center">Register</a>
      </div>
      <div id="qs-mobile-student-actions" class="hidden grid grid-cols-2 gap-2">
        <a href="${r}dashboard/" class="px-3 py-2 rounded-lg text-xs font-semibold bg-indigo-600 text-white text-center">My Dashboard</a>
        <button id="qs-mobile-logout-btn" type="button" class="px-3 py-2 rounded-lg text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">Logout</button>
      </div>
    </div>
  </header>

  <main class="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
${contentHtml}
  </main>

  <footer class="border-t border-slate-200 bg-white py-7 mt-auto">
    <div class="max-w-6xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600">
      <div>
        <strong class="text-slate-900">QuizSthal</strong> — Learn. Practice. Achieve.
        <span class="mx-2 text-slate-300">•</span>
        <span>100% Free Educational Platform</span>
      </div>
      <nav aria-label="Footer navigation" class="flex flex-wrap items-center gap-4">
        <a href="${r}verify/" class="font-semibold text-indigo-700 hover:underline">Verify Certificate</a>
        <a href="${r}about/" class="hover:text-indigo-600">About</a>
        <a href="${r}contact/" class="hover:text-indigo-600">Contact</a>
        <a href="${r}privacy/" class="hover:text-indigo-600">Privacy Policy</a>
        <a href="${r}terms/" class="hover:text-indigo-600">Terms &amp; Conditions</a>
        <a href="${r}admin/" class="hover:text-indigo-600">Admin</a>
      </nav>
    </div>
  </footer>
</body>
</html>
`;
}
