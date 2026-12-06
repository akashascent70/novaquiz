import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { renderPage } from './templates/layout.mjs';
import { getPublicPages } from './pages/publicPages.mjs';
import { getLearningPages } from './pages/learningPages.mjs';
import { getAppPages } from './pages/appPages.mjs';

const root = process.cwd();
const isWin = process.platform === 'win32';
const tailwindBin = path.join(root, 'node_modules', '.bin', isWin ? 'tailwindcss.cmd' : 'tailwindcss');

function loadSiteUrl() {
  if (process.env.SITE_URL && process.env.SITE_URL.trim()) {
    return process.env.SITE_URL.trim().replace(/\/+$/, '');
  }
  const envFile = path.join(root, '.env');
  if (fs.existsSync(envFile)) {
    const match = fs.readFileSync(envFile, 'utf8').match(/^SITE_URL=(.+)$/m);
    if (match && match[1].trim()) {
      return match[1].trim().replace(/^["']|["']$/g, '').replace(/\/+$/, '');
    }
  }
  return 'https://quizsthal.pages.dev';
}

const SITE_URL = loadSiteUrl();
console.log(`0. Generating QuizSthal static pages using SITE_URL=${SITE_URL}...`);

const allPages = [
  ...getPublicPages(SITE_URL),
  ...getLearningPages(SITE_URL),
  ...getAppPages(SITE_URL),
];

for (const page of allPages) {
  const outPath = path.join(root, page.relPath);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, renderPage({ ...page, siteUrl: SITE_URL }), 'utf8');
}
console.log(`   Generated ${allPages.length} HTML routes.`);

// Update sitemap.xml & robots.txt dynamically from SITE_URL
const todayStr = new Date().toISOString().slice(0, 10);
const indexable = allPages.filter((p) => !(p.robots || '').includes('noindex'));
const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${indexable
  .map((p) => {
    const cleanRel = p.relPath === 'index.html' ? '' : p.relPath.replace(/index\.html$/, '');
    const priority = cleanRel === '' ? '1.0' : (cleanRel === 'quiz/' || cleanRel === 'learn/' ? '0.95' : '0.8');
    return `  <url>\n    <loc>${SITE_URL}/${cleanRel}</loc>\n    <lastmod>${todayStr}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>${priority}</priority>\n  </url>`;
  })
  .join('\n')}
</urlset>
`;
fs.writeFileSync(path.join(root, 'sitemap.xml'), sitemapXml, 'utf8');

const robotsTxt = `User-agent: *
Allow: /
Disallow: /admin/
Disallow: /dashboard/

Sitemap: ${SITE_URL}/sitemap.xml
`;
fs.writeFileSync(path.join(root, 'robots.txt'), robotsTxt, 'utf8');

const manifestPath = path.join(root, 'site.webmanifest');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
manifest.start_url = `${SITE_URL}/`;
manifest.scope = `${SITE_URL}/`;
fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

// Sync siteUrl inside assets/js/quizsthal-config.js without touching Supabase keys
const cfgPath = path.join(root, 'assets/js/quizsthal-config.js');
if (fs.existsSync(cfgPath)) {
  const updatedCfg = fs.readFileSync(cfgPath, 'utf8').replace(
    /siteUrl:\s*'[^']*'/,
    `siteUrl: '${SITE_URL}'`
  );
  fs.writeFileSync(cfgPath, updatedCfg, 'utf8');
}

console.log('1. Compiling and minifying assets/css/quizsthal.css...');
if (isWin) {
  execFileSync('cmd.exe', ['/c', tailwindBin, '-i', 'src/styles.css', '-o', 'assets/css/quizsthal.css', '--minify'], {
    cwd: root,
    stdio: 'inherit',
  });
} else {
  execFileSync(tailwindBin, ['-i', 'src/styles.css', '-o', 'assets/css/quizsthal.css', '--minify'], {
    cwd: root,
    stdio: 'inherit',
  });
}
const cssStat = fs.statSync(path.join(root, 'assets/css/quizsthal.css'));
console.log(`   Built assets/css/quizsthal.css (${cssStat.size} bytes)`);

console.log('2. Syntax-checking modular JS files & JSON datasets...');
const jsDir = path.join(root, 'assets/js');
for (const file of fs.readdirSync(jsDir).filter((f) => f.endsWith('.js'))) {
  execFileSync(process.execPath, ['--check', path.join(jsDir, file)], { stdio: 'inherit' });
  console.log(`   OK: assets/js/${file}`);
}

for (const sub of ['assets/data/courses', 'assets/data/quizzes']) {
  const dir = path.join(root, sub);
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
    console.log(`   OK: ${sub}/${file}`);
  }
}

console.log('3. Verifying required production assets...');
const requiredFiles = [
  'index.html',
  '404.html',
  'quiz/index.html',
  'learn/index.html',
  'learn/computer-basics/index.html',
  'learn/30-days-challenge/index.html',
  'learn/ms-office/index.html',
  'learn/other-courses/index.html',
  'auth/index.html',
  'dashboard/index.html',
  'admin/index.html',
  'verify/index.html',
  'about/index.html',
  'contact/index.html',
  'privacy/index.html',
  'terms/index.html',
  '_headers',
  '_redirects',
  'favicon.svg',
  'site.webmanifest',
  'robots.txt',
  'sitemap.xml',
  'assets/css/quizsthal.css',
  'assets/img/quizsthal-logo.svg',
  'assets/vendor/jspdf.umd.min.js',
  'assets/vendor/qrcode.js',
];
for (const rel of requiredFiles) {
  if (!fs.existsSync(path.join(root, rel))) {
    throw new Error(`Missing required build asset: ${rel}`);
  }
}

console.log('4. Assembling clean production dist/ bundle for Cloudflare Pages...');
const distDir = path.join(root, 'dist');
fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });
const distRoots = [
  'index.html',
  '404.html',
  'favicon.svg',
  'google62d981af2d10b8a8.html',
  'robots.txt',
  'site.webmanifest',
  'sitemap.xml',
  '_headers',
  '_redirects',
  'quiz',
  'learn',
  'auth',
  'dashboard',
  'admin',
  'verify',
  'about',
  'contact',
  'privacy',
  'terms',
  'it-skills-quiz',
  'soft-skills-quiz',
  'sample-tailoring-quiz',
  'study-guide',
  'assets',
];
let distCount = 0;
function copyToDist(rel) {
  const src = path.join(root, rel);
  const dst = path.join(distDir, rel);
  if (!fs.existsSync(src)) return;
  const st = fs.statSync(src);
  if (st.isDirectory()) {
    fs.mkdirSync(dst, { recursive: true });
    for (const child of fs.readdirSync(src)) {
      copyToDist(path.join(rel, child));
    }
  } else {
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
    distCount += 1;
  }
}
for (const entry of distRoots) copyToDist(entry);
console.log(`   Assembled ${distCount} clean files into dist/`);
console.log('QuizSthal production build verified with 0 errors.');
