import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const root = process.cwd();
const imgDir = path.join(root, 'assets', 'img');
fs.mkdirSync(imgDir, { recursive: true });

const faviconSvg = fs.readFileSync(path.join(root, 'favicon.svg'), 'utf8');

const ogHtml = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1200px;
    height: 630px;
    font-family: system-ui, -apple-system, 'Segoe UI', Roboto, 'Noto Sans Devanagari', sans-serif;
    background: linear-gradient(135deg, #312e81 0%, #4f46e5 52%, #0d9488 100%);
    color: #ffffff;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 64px 72px;
    position: relative;
    overflow: hidden;
  }
  .left { max-width: 700px; }
  .pill {
    display: inline-block; padding: 8px 18px; border-radius: 999px;
    background: rgba(255,255,255,0.16); color: #fde68a; font-weight: 700;
    font-size: 18px; letter-spacing: 0.4px; margin-bottom: 22px;
  }
  .brand-row { display: flex; align-items: center; gap: 20px; margin-bottom: 18px; }
  .brand-title { font-size: 64px; font-weight: 900; letter-spacing: -1.5px; }
  .tagline { font-size: 26px; font-weight: 700; color: #fde047; margin-bottom: 16px; }
  .subtitle { font-size: 25px; font-weight: 500; line-height: 1.4; color: #e0e7ff; margin-bottom: 28px; }
  .tags { display: flex; flex-wrap: wrap; gap: 12px; }
  .tag {
    background: rgba(15, 23, 42, 0.28); border: 1px solid rgba(255,255,255,0.22);
    padding: 10px 16px; border-radius: 12px; font-size: 17px; font-weight: 600;
  }
  .card {
    width: 340px; background: rgba(255,255,255,0.97); color: #0f172a;
    border-radius: 24px; padding: 28px; box-shadow: 0 24px 60px rgba(15,23,42,0.35);
  }
  .card-title { font-size: 14px; font-weight: 800; color: #4f46e5; text-transform: uppercase; letter-spacing: 0.8px; margin-bottom: 14px; }
  .stat { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 14px; padding: 14px 16px; margin-bottom: 12px; }
  .stat-val { font-size: 24px; font-weight: 900; color: #0f172a; }
  .stat-lbl { font-size: 13px; color: #64748b; font-weight: 600; }
</style>
</head>
<body>
  <div class="left">
    <div class="pill">100% FREE EDUCATIONAL PLATFORM</div>
    <div class="brand-row">
      <div style="width:76px;height:76px;">${faviconSvg.replace('width="64" height="64"', 'width="76" height="76"')}</div>
      <div class="brand-title">QuizSthal</div>
    </div>
    <div class="tagline">Learn. Practice. Achieve.</div>
    <div class="subtitle">Structured Learning Roadmaps, Student Quizzes, 30-Day Challenge &amp; Verifiable PDF Certificates</div>
    <div class="tags">
      <span class="tag">Student Quiz</span>
      <span class="tag">30 Days Challenge</span>
      <span class="tag">Complete MS Office</span>
      <span class="tag">QR Verified PDF</span>
    </div>
  </div>
  <div class="card">
    <div class="card-title">QuizSthal Tracks</div>
    <div class="stat"><div class="stat-val">30 Days</div><div class="stat-lbl">Computer Challenge Roadmap</div></div>
    <div class="stat"><div class="stat-val">MS Office</div><div class="stat-lbl">Word, Excel &amp; PowerPoint</div></div>
    <div class="stat" style="margin-bottom:0;"><div class="stat-val">PDF + QR</div><div class="stat-lbl">Verifiable Certificates</div></div>
  </div>
</body>
</html>`;

async function launchBrowser() {
  for (const opts of [{ headless: true }, { headless: true, channel: 'chrome' }, { headless: true, channel: 'msedge' }]) {
    try { return await chromium.launch(opts); } catch {}
  }
  throw new Error('No Chromium, Chrome, or Edge browser available for image generation.');
}

const browser = await launchBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.setContent(ogHtml, { waitUntil: 'load' });
  await page.screenshot({ path: path.join(imgDir, 'og-quizsthal.png'), type: 'png' });

  for (const size of [192, 512]) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(
      `<!DOCTYPE html><html><body style="margin:0;padding:0;background:transparent;display:flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;">${faviconSvg.replace('width="64" height="64"', `width="${size}" height="${size}"`)}</body></html>`,
      { waitUntil: 'load' }
    );
    await page.screenshot({ path: path.join(imgDir, `icon-${size}.png`), type: 'png', omitBackground: true });
  }
  console.log('Generated og-quizsthal.png (1200x630), icon-192.png, and icon-512.png.');
} finally {
  await browser.close();
}
