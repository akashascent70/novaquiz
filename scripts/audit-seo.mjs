import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const SITE_BASE = 'https://akashascent70.github.io/novaquiz';

const INDEXABLE_PAGES = [
  { file: 'index.html', url: `${SITE_BASE}/` },
  { file: 'it-skills-quiz/index.html', url: `${SITE_BASE}/it-skills-quiz/` },
  { file: 'soft-skills-quiz/index.html', url: `${SITE_BASE}/soft-skills-quiz/` },
  { file: 'sample-tailoring-quiz/index.html', url: `${SITE_BASE}/sample-tailoring-quiz/` },
  { file: 'study-guide/index.html', url: `${SITE_BASE}/study-guide/` },
  { file: 'faq/index.html', url: `${SITE_BASE}/faq/` },
];

const ALL_HTML_FILES = [...INDEXABLE_PAGES.map((p) => p.file), '404.html'];

const failures = [];
const seenTitles = new Set();
const seenDescs = new Set();

function assert(cond, msg) {
  if (!cond) failures.push(msg);
}

// 1. Google verification untouched + deprecated file removed
assert(
  fs.existsSync(path.join(root, 'google62d981af2d10b8a8.html')) &&
    fs.readFileSync(path.join(root, 'google62d981af2d10b8a8.html'), 'utf8').trim() ===
      'google-site-verification: google62d981af2d10b8a8.html',
  'google62d981af2d10b8a8.html must remain untouched'
);
assert(!fs.existsSync(path.join(root, 'google_sheets_backend.txt')), 'google_sheets_backend.txt must be removed');

// 2. robots.txt & sitemap.xml & site.webmanifest
const robots = fs.readFileSync(path.join(root, 'robots.txt'), 'utf8');
assert(robots.includes(`Sitemap: ${SITE_BASE}/sitemap.xml`), 'robots.txt must include exact sitemap URL');

const sitemapXml = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
const sitemapLocs = Array.from(sitemapXml.matchAll(/<loc>(.*?)<\/loc>/g)).map((m) => m[1].trim());
assert(sitemapLocs.length === INDEXABLE_PAGES.length, `sitemap.xml has ${sitemapLocs.length} URLs, expected ${INDEXABLE_PAGES.length}`);
for (const p of INDEXABLE_PAGES) {
  assert(sitemapLocs.includes(p.url), `sitemap.xml missing URL: ${p.url}`);
}

const manifest = JSON.parse(fs.readFileSync(path.join(root, 'site.webmanifest'), 'utf8'));
assert(manifest.name && manifest.name.includes('NovaQuiz'), 'site.webmanifest must contain NovaQuiz name');
for (const icon of manifest.icons || []) {
  const iconPath = path.join(root, icon.src);
  assert(fs.existsSync(iconPath), `site.webmanifest icon missing on disk: ${icon.src}`);
}

// 3. Per-page SEO, JSON-LD, internal links, images, scripts, and no CDN/secret audit
for (const relFile of ALL_HTML_FILES) {
  const fullPath = path.join(root, relFile);
  const html = fs.readFileSync(fullPath, 'utf8');
  const pageDir = path.dirname(fullPath);
  const is404 = relFile === '404.html';

  // Unique title & description
  const titleMatch = html.match(/<title>(.*?)<\/title>/i);
  assert(Boolean(titleMatch && titleMatch[1].trim()), `${relFile}: missing <title>`);
  if (titleMatch) {
    assert(!seenTitles.has(titleMatch[1]), `${relFile}: duplicate <title>: ${titleMatch[1]}`);
    seenTitles.add(titleMatch[1]);
    assert(titleMatch[1].includes('NovaQuiz'), `${relFile}: title should include NovaQuiz`);
  }

  const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i);
  assert(Boolean(descMatch && descMatch[1].trim().length >= 50), `${relFile}: missing or short meta description`);
  if (descMatch) {
    assert(!seenDescs.has(descMatch[1]), `${relFile}: duplicate meta description`);
    seenDescs.add(descMatch[1]);
  }

  // Robots & Canonical
  const robotsMeta = html.match(/<meta\s+name="robots"\s+content="([^"]*)"/i);
  assert(Boolean(robotsMeta), `${relFile}: missing robots meta`);
  if (is404) {
    assert(robotsMeta && robotsMeta[1].includes('noindex'), '404.html must have noindex');
  } else {
    assert(robotsMeta && robotsMeta[1].includes('index, follow'), `${relFile}: must allow index, follow`);
    const expectedCanonical = INDEXABLE_PAGES.find((p) => p.file === relFile).url;
    const canonMatch = html.match(/<link\s+rel="canonical"\s+href="([^"]*)"/i);
    assert(canonMatch && canonMatch[1] === expectedCanonical, `${relFile}: canonical mismatch (expected ${expectedCanonical})`);
  }

  // Zero render-blocking CDNs
  const bannedCdns = ['cdn.tailwindcss.com', 'unpkg.com/lucide', 'fonts.googleapis.com', 'canvas-confetti'];
  for (const banned of bannedCdns) {
    assert(!html.includes(banned), `${relFile}: still references banned external CDN: ${banned}`);
  }

  // Script tags must use defer (except inline application/ld+json)
  for (const tag of html.matchAll(/<script\b([^>]*)>/gi)) {
    const attrs = tag[1];
    if (/src\s*=/.test(attrs)) {
      assert(/\bdefer\b/.test(attrs), `${relFile}: external <script> must have defer attribute (${attrs.trim()})`);
    }
  }

  // JSON-LD syntax & no fake ratings
  for (const block of html.matchAll(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/gi)) {
    try {
      const parsed = JSON.parse(block[1]);
      const serialized = JSON.stringify(parsed);
      assert(!serialized.includes('AggregateRating') && !serialized.includes('"Review"'), `${relFile}: fake rating/review found in JSON-LD`);
    } catch (err) {
      failures.push(`${relFile}: invalid JSON-LD (${err.message})`);
    }
  }

  // Image alt, width, height & local existence
  for (const imgTag of html.matchAll(/<img\b([^>]*)>/gi)) {
    const attrs = imgTag[1];
    assert(/\balt="[^"]+"/.test(attrs), `${relFile}: <img> missing non-empty alt (${attrs})`);
    assert(/\bwidth="\d+"/.test(attrs), `${relFile}: <img> missing width (${attrs})`);
    assert(/\bheight="\d+"/.test(attrs), `${relFile}: <img> missing height (${attrs})`);
    const srcMatch = attrs.match(/\bsrc="([^"]+)"/);
    if (srcMatch && !/^https?:\/\//i.test(srcMatch[1])) {
      const resolved = path.resolve(pageDir, srcMatch[1]);
      assert(fs.existsSync(resolved), `${relFile}: broken image path ${srcMatch[1]}`);
    }
  }

  // Internal link & stylesheet check
  for (const attrMatch of html.matchAll(/\b(?:href|src)="([^"]+)"/gi)) {
    let target = attrMatch[1];
    if (/^(https?:|mailto:|tel:|data:|#|javascript:)/i.test(target)) continue;
    target = target.split('#')[0].split('?')[0];
    if (!target) {
      // e.g. "?course=it#start"
      continue;
    }
    const resolved = path.resolve(pageDir, target);
    const exists = fs.existsSync(resolved) || fs.existsSync(path.join(resolved, 'index.html'));
    assert(exists, `${relFile}: broken internal target "${attrMatch[1]}" -> ${resolved}`);
  }
}

// 4. Secret & hardcoded PIN check across all client files
const clientFiles = [
  ...ALL_HTML_FILES,
  ...fs.readdirSync(path.join(root, 'assets/js')).map((f) => path.join('assets/js', f)),
];
for (const rel of clientFiles) {
  const txt = fs.readFileSync(path.join(root, rel), 'utf8');
  assert(!txt.includes('rmbjs123'), `${rel}: contains legacy hardcoded PIN`);
  assert(!/antigravity/i.test(txt), `${rel}: contains internal tool reference`);
  assert(!/sb_secret_[A-Za-z0-9_-]+/.test(txt), `${rel}: contains exposed Supabase secret key`);
  assert(!/service_role\s*[:=]\s*['"][A-Za-z0-9._-]+['"]/.test(txt), `${rel}: contains hardcoded service_role credential`);
  assert(!txt.includes('script.google.com/macros/s/'), `${rel}: references legacy Google Apps Script endpoint`);
}

if (failures.length > 0) {
  console.error('SEO & Security Audit FAILED:\n' + failures.map((f) => ` - ${f}`).join('\n'));
  process.exit(1);
}

console.log(`SEO & Security Audit PASSED across ${ALL_HTML_FILES.length} HTML pages and ${clientFiles.length} client files (0 broken links, 0 exposed secrets).`);
