import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const SITE_URL = (process.env.SITE_URL || 'https://quizsthal.pages.dev').trim().replace(/\/+$/, '');

const HTML_ROUTES = [
  'index.html',
  'quiz/index.html',
  'learn/index.html',
  'learn/computer-basics/index.html',
  'learn/30-days-challenge/index.html',
  'learn/ms-office/index.html',
  'learn/other-courses/index.html',
  'learn/course/index.html',
  'auth/index.html',
  'dashboard/index.html',
  'admin/index.html',
  'verify/index.html',
  'about/index.html',
  'contact/index.html',
  'privacy/index.html',
  'terms/index.html',
  'it-skills-quiz/index.html',
  'soft-skills-quiz/index.html',
  'sample-tailoring-quiz/index.html',
  'study-guide/index.html',
  '404.html',
];

const failures = [];
const seenTitles = new Set();
const seenDescs = new Set();

function assert(cond, msg) {
  if (!cond) failures.push(msg);
}

// 1. robots.txt must block /admin/ and /dashboard/ and expose sitemap
const robots = fs.readFileSync(path.join(root, 'robots.txt'), 'utf8');
assert(robots.includes('Disallow: /admin/'), 'robots.txt must disallow /admin/');
assert(robots.includes('Disallow: /dashboard/'), 'robots.txt must disallow /dashboard/');
assert(robots.includes(`Sitemap: ${SITE_URL}/sitemap.xml`), 'robots.txt must include SITE_URL sitemap');

// 2. sitemap.xml excludes noindex pages & uses SITE_URL
const sitemapXml = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
const locs = Array.from(sitemapXml.matchAll(/<loc>(.*?)<\/loc>/g)).map((m) => m[1].trim());
assert(!locs.some((u) => u.includes('/admin/') || u.includes('/dashboard/') || u.includes('/auth/')), 'sitemap.xml must exclude private/noindex routes');
assert(locs.every((u) => u.startsWith(SITE_URL)), 'All sitemap URLs must use SITE_URL');

// 3. site.webmanifest checks
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'site.webmanifest'), 'utf8'));
assert(manifest.name && manifest.name.includes('QuizSthal'), 'site.webmanifest must contain QuizSthal');
assert(manifest.start_url === `${SITE_URL}/`, 'site.webmanifest start_url must use SITE_URL');
assert(manifest.scope === `${SITE_URL}/`, 'site.webmanifest scope must use SITE_URL');
for (const icon of manifest.icons || []) {
  assert(fs.existsSync(path.join(root, icon.src)), `Manifest icon missing: ${icon.src}`);
}

// 4. Per-page SEO, zero legacy brand, strict 2-section nav, no CDN, no videos, no secrets
for (const relFile of HTML_ROUTES) {
  const fullPath = path.join(root, relFile);
  const html = fs.readFileSync(fullPath, 'utf8');
  const pageDir = path.dirname(fullPath);
  const isNoindex = ['404.html', 'admin/index.html', 'dashboard/index.html', 'auth/index.html'].includes(relFile);

  const titleMatch = html.match(/<title>(.*?)<\/title>/i);
  assert(Boolean(titleMatch && titleMatch[1].trim()), `${relFile}: missing <title>`);
  if (titleMatch) {
    assert(!seenTitles.has(titleMatch[1]), `${relFile}: duplicate title ${titleMatch[1]}`);
    seenTitles.add(titleMatch[1]);
    assert(titleMatch[1].includes('QuizSthal'), `${relFile}: title must include QuizSthal`);
  }

  const cleanRel = relFile === 'index.html' ? '' : relFile.replace(/index\.html$/, '');
  const expectedPageUrl = `${SITE_URL}/${cleanRel}`;
  const ogSiteName = html.match(/<meta\s+property="og:site_name"\s+content="([^"]*)"/i);
  assert(ogSiteName && ogSiteName[1] === 'QuizSthal', `${relFile}: Open Graph site name must be QuizSthal`);
  const ogUrl = html.match(/<meta\s+property="og:url"\s+content="([^"]*)"/i);
  assert(ogUrl && ogUrl[1] === expectedPageUrl, `${relFile}: Open Graph URL mismatch`);
  const ogImage = html.match(/<meta\s+property="og:image"\s+content="([^"]*)"/i);
  assert(ogImage && ogImage[1] === `${SITE_URL}/assets/img/og-quizsthal.png`, `${relFile}: Open Graph image URL mismatch`);
  const twitterTitle = html.match(/<meta\s+name="twitter:title"\s+content="([^"]*)"/i);
  assert(twitterTitle && twitterTitle[1].includes('QuizSthal'), `${relFile}: Twitter title must include QuizSthal`);
  const twitterImage = html.match(/<meta\s+name="twitter:image"\s+content="([^"]*)"/i);
  assert(twitterImage && twitterImage[1] === `${SITE_URL}/assets/img/og-quizsthal.png`, `${relFile}: Twitter image URL mismatch`);

  const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i);
  assert(Boolean(descMatch && descMatch[1].trim().length >= 40), `${relFile}: missing or short meta description`);
  if (descMatch) {
    assert(!seenDescs.has(descMatch[1]), `${relFile}: duplicate description`);
    seenDescs.add(descMatch[1]);
  }

  const robotsMeta = html.match(/<meta\s+name="robots"\s+content="([^"]*)"/i);
  if (isNoindex) {
    assert(robotsMeta && robotsMeta[1].includes('noindex'), `${relFile}: private/404 page must have noindex`);
  } else {
    assert(robotsMeta && robotsMeta[1].includes('index, follow'), `${relFile}: public page must have index, follow`);
    const canonMatch = html.match(/<link\s+rel="canonical"\s+href="([^"]*)"/i);
    assert(canonMatch && canonMatch[1] === expectedPageUrl, `${relFile}: canonical URL mismatch`);
  }

  // Strictly NO CDNs or video embeds
  assert(!/<video\b|<iframe[^>]+youtube/i.test(html), `${relFile}: video/YouTube embed prohibited`);
  for (const banned of ['cdn.tailwindcss.com', 'unpkg.com', 'fonts.googleapis.com', 'canvas-confetti']) {
    assert(!html.includes(banned), `${relFile}: external CDN prohibited (${banned})`);
  }

  // Check primary nav strictly contains ONLY 2 links: Student Quiz & Learning Path
  const navMatch = html.match(/<nav aria-label="Main navigation"[^>]*>([\s\S]*?)<\/nav>/i);
  assert(Boolean(navMatch), `${relFile}: missing Main navigation`);
  if (navMatch) {
    const linkMatches = Array.from(navMatch[1].matchAll(/<a\b[^>]*>(.*?)<\/a>/gi)).map((m) => m[1].trim());
    assert(linkMatches.length === 2 && linkMatches[0] === 'Student Quiz' && linkMatches[1] === 'Learning Path', `${relFile}: primary nav must have strictly 2 sections (Student Quiz, Learning Path)`);
  }

  for (const tag of html.matchAll(/<script\b([^>]*)>/gi)) {
    if (/src\s*=/.test(tag[1])) assert(/\bdefer\b/.test(tag[1]), `${relFile}: external script must have defer`);
  }

  const structuredDataBlocks = Array.from(html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi));
  for (const block of structuredDataBlocks) {
    try {
      const structuredData = JSON.parse(block[1]);
      const structuredUrls = [];
      const collectUrls = (value) => {
        if (Array.isArray(value)) {
          value.forEach(collectUrls);
        } else if (value && typeof value === 'object') {
          for (const [key, nested] of Object.entries(value)) {
            if (key === 'url' && typeof nested === 'string') structuredUrls.push(nested);
            collectUrls(nested);
          }
        }
      };
      collectUrls(structuredData);
      assert(structuredUrls.length > 0, `${relFile}: JSON-LD must contain website URLs`);
      assert(structuredUrls.every((url) => url.startsWith(`${SITE_URL}/`)), `${relFile}: JSON-LD URL must use SITE_URL`);
    } catch (error) {
      assert(false, `${relFile}: invalid JSON-LD (${error.message})`);
    }
  }

  for (const attrMatch of html.matchAll(/\b(?:href|src)="([^"]+)"/gi)) {
    let target = attrMatch[1];
    if (/^(https?:|mailto:|tel:|data:|#|javascript:)/i.test(target)) continue;
    target = target.split('#')[0].split('?')[0];
    if (!target) continue;
    const resolved = target.startsWith('/') ? path.join(root, target.slice(1)) : path.resolve(pageDir, target);
    const exists = fs.existsSync(resolved) || fs.existsSync(path.join(resolved, 'index.html'));
    assert(exists, `${relFile}: broken internal link "${attrMatch[1]}"`);
  }
}

// 5. Secret & banned reference check across all JS files
const jsFiles = fs.readdirSync(path.join(root, 'assets/js')).map((f) => path.join('assets/js', f));
for (const rel of jsFiles) {
  const txt = fs.readFileSync(path.join(root, rel), 'utf8');
  assert(!/sb_secret_[A-Za-z0-9_-]+/.test(txt), `${rel}: exposed Supabase secret key`);
  assert(!/service_role\s*[:=]\s*['"][A-Za-z0-9._-]+['"]/.test(txt), `${rel}: exposed service_role credential`);
  assert(!/script\.google\.com\/macros\/s\//.test(txt), `${rel}: legacy Apps Script URL`);
}

if (failures.length > 0) {
  console.error('SEO & Security Audit FAILED:\n' + failures.map((f) => ` - ${f}`).join('\n'));
  process.exit(1);
}
console.log(`QuizSthal SEO & Security Audit PASSED across ${HTML_ROUTES.length} HTML routes and ${jsFiles.length} JS files (0 URL/metadata errors, 0 broken links, 0 exposed secrets).`);
