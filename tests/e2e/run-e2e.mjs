import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const root = process.cwd();

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

function startStaticServer() {
  const server = http.createServer((req, res) => {
    const cleanUrl = (req.url || '/').split('?')[0].split('#')[0];
    // Simulate Cloudflare Pages _redirects for /verify/*
    if (cleanUrl.startsWith('/verify/') && !cleanUrl.endsWith('.html')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(fs.readFileSync(path.join(root, 'verify/index.html'), 'utf8'));
      return;
    }

    let filePath = path.join(root, cleanUrl === '/' ? 'index.html' : cleanUrl.replace(/^\/+/, ''));
    if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
      filePath = path.join(filePath, 'index.html');
    }
    if (!fs.existsSync(filePath)) {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(fs.readFileSync(path.join(root, '404.html'), 'utf8'));
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, baseUrl: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

async function launchBrowser() {
  for (const opts of [{ headless: true }, { headless: true, channel: 'chrome' }, { headless: true, channel: 'msedge' }]) {
    try { return await chromium.launch(opts); } catch {}
  }
  throw new Error('No Chromium, Chrome, or Edge browser available.');
}

function createMockBackendStore() {
  const itQuestions = JSON.parse(fs.readFileSync(path.join(root, 'assets/data/quizzes/it.json'), 'utf8'));
  return {
    students: [],
    attempts: [],
    enrollments: [],
    lessonProgress: [],
    certificates: [],
    courses: [],
    courseVideos: [],
    courseBanks: {
      it: { course_id: 'it', questions: itQuestions, active_date: '2026-12-05', updated_at: '2026-12-05T10:00:00Z' },
    },
    portalSettings: {
      id: 'default',
      settings: { centerName: 'QuizSthal', timerMinutes: 30, passPercent: 40, questionsPerQuiz: 0, shuffleQuestions: false },
      updated_at: '2026-12-05T10:00:00Z',
    },
  };
}

async function attachMockSupabase(context, store) {
  await context.route('https://*.supabase.co/**', async (route) => {
    const req = route.request();
    const url = req.url();
    const method = req.method().toUpperCase();

    if (url.includes('/functions/v1/student-register')) {
      const body = JSON.parse(req.postData() || '{}');
      const dup = store.students.find((s) => s.email === body.email || s.mobile_number === body.mobile_number);
      if (dup) {
        return route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: 'Duplicate email or mobile' }) });
      }
      const profile = {
        id: `stu-${store.students.length + 1}`,
        full_name: body.full_name,
        email: body.email,
        mobile_number: body.mobile_number,
        role: 'student',
        account_status: 'active',
        created_at: new Date().toISOString(),
      };
      store.students.unshift(profile);
      return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ ok: true, profile }) });
    }

    if (url.includes('/auth/v1/token')) {
      const body = JSON.parse(req.postData() || '{}');
      if (body.email === 'admin@quizsthal.test') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            access_token: 'mock-admin-jwt',
            refresh_token: 'mock-admin-refresh',
            expires_at: Math.floor(Date.now() / 1000) + 3600,
            user: { id: 'admin-uid', email: 'admin@quizsthal.test' },
          }),
        });
      }
      const stu = store.students.find((s) => s.email === String(body.email || '').toLowerCase());
      if (!stu) {
        return route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error_description: 'Invalid login credentials' }) });
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          access_token: `mock-stu-jwt-${stu.id}`,
          refresh_token: 'mock-stu-refresh',
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          user: { id: stu.id, email: stu.email },
        }),
      });
    }

    if (url.includes('/rest/v1/admin_users')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ user_id: 'admin-uid' }]) });
    }

    if (url.includes('/rest/v1/student_profiles')) {
      if (method === 'GET') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(store.students) });
      }
      if (method === 'PATCH') {
        const body = JSON.parse(req.postData() || '{}');
        const idMatch = url.match(/id=eq\.([^&]+)/);
        if (idMatch) {
          const target = store.students.find((s) => s.id === decodeURIComponent(idMatch[1]));
          if (target) Object.assign(target, body);
        }
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(store.students.slice(0, 1)) });
      }
    }

    if (url.includes('/functions/v1/fetch-quiz-paper')) {
      const qid = new URL(url).searchParams.get('quiz_id') || 'it';
      const bank = (store.courseBanks[qid] && store.courseBanks[qid].questions) || store.courseBanks.it.questions;
      const sanitized = bank.map(({ correctIndex, ...rest }) => rest);
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, quiz: { id: qid }, questions: sanitized }) });
    }

    if (url.includes('/functions/v1/submit-quiz-attempt')) {
      const body = JSON.parse(req.postData() || '{}');
      const bank = store.courseBanks.it.questions;
      const map = new Map(bank.map((q) => [q.id, q]));
      let score = 0;
      const review = (body.answers || []).map((a) => {
        const q = map.get(a.id);
        if (q && a.selected === q.correctIndex) score += 1;
        return {
          id: a.id,
          topic: q ? q.topic : 'General',
          prompt: q ? q.prompt : '',
          choices: q ? q.choices : ['A', 'B', 'C', 'D'],
          selected: a.selected,
          correctIndex: q ? q.correctIndex : 0,
          marked: Boolean(a.marked),
        };
      });
      const total = review.length || 1;
      const percentage = Number(((score / total) * 100).toFixed(2));
      const attempt = {
        id: `att-${store.attempts.length + 1}`,
        user_id: store.students[0] ? store.students[0].id : null,
        quiz_id: body.quiz_id,
        course_id: body.course_id,
        student_name: body.student_name,
        mobile_number: body.mobile_number,
        score,
        total,
        percentage,
        passed: percentage >= 40,
        duration_seconds: body.duration_seconds || 10,
        server_verified: true,
        submitted_at: new Date().toISOString(),
        answer_review: review,
      };
      store.attempts.unshift(attempt);
      return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ ok: true, attempt }) });
    }

    if (url.includes('/functions/v1/complete-lesson')) {
      const body = JSON.parse(req.postData() || '{}');
      const row = {
        id: `lp-${store.lessonProgress.length + 1}`,
        user_id: store.students[0] ? store.students[0].id : 'stu-1',
        course_id: body.course_id,
        lesson_id: body.lesson_id,
        day_number: body.day_number,
        completed: true,
        completed_at: new Date().toISOString(),
      };
      store.lessonProgress.push(row);
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, progress: row }) });
    }

    if (url.includes('/functions/v1/issue-certificate')) {
      const body = JSON.parse(req.postData() || '{}');
      const stu = store.students[0] || { id: 'stu-1', full_name: 'Ananya Verma' };
      const cert = {
        id: `cert-uuid-${store.certificates.length + 1}`,
        certificate_number: `QS-2026-000${101 + store.certificates.length}`,
        user_id: stu.id,
        student_name: stu.full_name,
        course_id: body.course_id,
        course_title: body.course_id === 'it' ? 'IT Skills Quiz' : body.course_id,
        template_type: 'course_assessment',
        duration_label: 'Verified Assessment',
        score: 45,
        total: 50,
        percentage: 90,
        grade: 'A+ (Distinction)',
        issued_at: new Date().toISOString(),
        status: 'valid',
      };
      store.certificates.unshift(cert);
      return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ ok: true, certificate: cert }) });
    }

    if (url.includes('/rest/v1/rpc/verify_certificate_public')) {
      const body = JSON.parse(req.postData() || '{}');
      const found = store.certificates.find((c) => c.certificate_number.toUpperCase() === String(body.cert_no || '').toUpperCase());
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(found ? [{
          certificate_number: found.certificate_number,
          student_name: found.student_name,
          course_title: found.course_title,
          template_type: found.template_type,
          duration_label: found.duration_label,
          score: found.score,
          total: found.total,
          percentage: found.percentage,
          grade: found.grade,
          issued_at: found.issued_at,
          status: found.status,
          revoked_reason: found.status === 'revoked' ? found.revoked_reason : null,
        }] : []),
      });
    }

    if (url.includes('/rest/v1/certificates')) {
      if (method === 'GET') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(store.certificates) });
      }
      if (method === 'PATCH') {
        const body = JSON.parse(req.postData() || '{}');
        if (store.certificates[0]) Object.assign(store.certificates[0], body);
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(store.certificates) });
      }
    }

    if (url.includes('/rest/v1/course_banks')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(Object.values(store.courseBanks)) });
    }
    if (url.includes('/rest/v1/portal_settings')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([store.portalSettings]) });
    }
    if (url.includes('/rest/v1/quiz_attempts')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(store.attempts) });
    }
    if (url.includes('/rest/v1/enrollments')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(store.enrollments) });
    }
    if (url.includes('/rest/v1/lesson_progress')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(store.lessonProgress) });
    }
    if (url.includes('/rest/v1/courses')) {
      if (method === 'GET') {
        const isPubOnly = url.includes('is_published=eq.true');
        const orMatch = url.match(/or=\(id\.eq\.([^,]+),/);
        let list = store.courses.filter((c) => (!isPubOnly || c.is_published !== false));
        if (orMatch) {
          const key = decodeURIComponent(orMatch[1]);
          list = list.filter((c) => c.id === key || c.slug === key);
        }
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(list) });
      }
      if (method === 'POST') {
        const body = JSON.parse(req.postData() || '{}');
        const idx = store.courses.findIndex((c) => c.id === body.id);
        const rec = { updated_at: new Date().toISOString(), ...body };
        if (idx >= 0) store.courses[idx] = rec;
        else store.courses.push(rec);
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([rec]) });
      }
    }
    if (url.includes('/rest/v1/course_videos')) {
      if (method === 'GET') {
        const cidMatch = url.match(/course_id=eq\.([^&]+)/);
        const cid = cidMatch ? decodeURIComponent(cidMatch[1]) : '';
        const list = store.courseVideos.filter((v) => !cid || v.course_id === cid);
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(list) });
      }
      if (method === 'POST') {
        const body = JSON.parse(req.postData() || '{}');
        const idx = store.courseVideos.findIndex((v) => v.course_id === body.course_id && v.lesson_id === body.lesson_id);
        if (idx >= 0) store.courseVideos[idx] = body;
        else store.courseVideos.push(body);
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([body]) });
      }
      if (method === 'DELETE') {
        return route.fulfill({ status: 204, body: '' });
      }
    }

    return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
}

const results = [];
function pass(label) {
  results.push(label);
  console.log(`  PASS: ${label}`);
}

const { server, baseUrl } = await startStaticServer();
const browser = await launchBrowser();

try {
  const store = createMockBackendStore();

  // ==================== TEST 1: STUDENT REGISTRATION + ADMIN SYNC + DASHBOARD PROTECTION ====================
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await attachMockSupabase(ctx, store);
    const page = await ctx.newPage();

    // Unauthenticated student visiting /dashboard/ sees auth gate
    await page.goto(`${baseUrl}/dashboard/`, { waitUntil: 'networkidle' });
    assert.equal(await page.isVisible('#dash-auth-gate'), true, 'Guest must see auth gate on /dashboard/');

    // Register a new student
    await page.goto(`${baseUrl}/auth/?mode=register`, { waitUntil: 'networkidle' });
    await page.fill('#reg-full-name', 'Ananya Verma');
    await page.fill('#reg-email', 'ananya@quizsthal.test');
    await page.fill('#reg-mobile', '9876501234');
    await page.fill('#reg-password', 'StrongPass123');
    await page.click('#reg-submit-btn');

    await page.waitForURL('**/dashboard/**', { timeout: 10000 });
    await page.waitForSelector('#dash-main-content:not(.hidden)');
    assert.ok((await page.textContent('#dash-welcome-name')).includes('Ananya Verma'));
    assert.equal(store.students.length, 1, 'New student must persist in backend student_profiles');

    // Open Admin Panel in a separate context and confirm Ananya Verma appears immediately!
    const adminCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await attachMockSupabase(adminCtx, store);
    const adminPage = await adminCtx.newPage();
    await adminPage.goto(`${baseUrl}/admin/`, { waitUntil: 'networkidle' });
    await adminPage.fill('#adm-login-email', 'admin@quizsthal.test');
    await adminPage.fill('#adm-login-password', 'AdminPass123');
    await adminPage.click('#adm-login-form button[type="submit"]');
    await adminPage.waitForSelector('#adm-dashboard-view:not(.hidden)');

    assert.equal(await adminPage.textContent('#adm-stat-total-students'), '1');
    await adminPage.click('[data-admin-tab="students"]');
    await adminPage.waitForSelector('#admin-tab-students:not(.hidden)');
    const rowText = await adminPage.textContent('#adm-students-tbody');
    assert.ok(rowText.includes('Ananya Verma') && rowText.includes('ananya@quizsthal.test') && rowText.includes('9876501234'));

    await adminCtx.close();
    await ctx.close();
    pass('Student Registration → Backend Persistence → Immediate Admin Panel Sync verified');
  }

  // ==================== TEST 2: QUIZ ENGINE (SERVER SCORE, AUTO-RESUME, PDF DOWNLOAD & QR VERIFY + REVOKE) ====================
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
    await attachMockSupabase(ctx, store);
    const page = await ctx.newPage();

    // Sign in as Ananya Verma
    await page.goto(`${baseUrl}/auth/`, { waitUntil: 'networkidle' });
    await page.fill('#login-email', 'ananya@quizsthal.test');
    await page.fill('#login-password', 'StrongPass123');
    await page.click('#student-login-form button[type="submit"]');
    await page.waitForURL('**/dashboard/**');

    // Launch IT Skills Quiz
    await page.goto(`${baseUrl}/quiz/?quiz=it`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#quiz-view-instructions:not(.hidden)');
    await page.click('#inst-start-btn');
    await page.waitForSelector('#quiz-view-live:not(.hidden)');

    // Answer first 25 questions correctly (check auto-resume across reload at Q2)
    await page.click('[data-option-idx="0"]');
    await page.click('#live-next-btn');
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('#quiz-view-live:not(.hidden)');
    assert.equal(await page.textContent('#live-progress-label'), 'Question 2 of 50', 'Auto-resume restored question 2');

    // Answer remaining questions rapidly and submit
    const bank = store.courseBanks.it.questions;
    for (let i = 1; i < bank.length; i += 1) {
      await page.click(`[data-option-idx="${bank[i].correctIndex}"]`);
      if (i < bank.length - 1) await page.click('#live-next-btn');
    }
    await page.click('#live-submit-btn');
    await page.waitForSelector('#qs-confirm-modal:not(.hidden)');
    await page.click('#qs-confirm-ok');

    await page.waitForSelector('#quiz-view-result:not(.hidden)');
    assert.ok((await page.textContent('#res-subline')).includes('Server Verified Score'), 'Must show Server Verified Score');
    assert.equal(await page.textContent('#res-score'), '50 / 50');

    // Open Certificate Modal & Download Landscape A4 PDF
    await page.click('#res-claim-cert-btn');
    await page.waitForSelector('#qs-certificate-modal:not(.hidden)');
    const certBadgeText = await page.textContent('#qs-cert-number');
    const certMatch = certBadgeText.match(/QS-\d{4}-\d+/);
    assert.ok(certMatch, 'Issued certificate number must follow QS-YYYY-NNNNNN');
    const certNo = certMatch[0];

    await page.waitForTimeout(400);
    const qrSrc = await page.getAttribute('#qs-cert-qr-img', 'src');
    assert.ok(qrSrc && qrSrc.startsWith('data:image/'), 'QR code image data URL must render');

    const [pdfDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.click('#qs-cert-download-pdf-btn'),
    ]);
    assert.match(pdfDownload.suggestedFilename(), /^QuizSthal_Certificate_QS-\d{4}-\d+\.pdf$/);
    const dlPath = await pdfDownload.path();
    assert.ok(fs.statSync(dlPath).size > 2000, 'Downloaded PDF binary must be valid non-empty PDF');

    // Public Verification Page (/verify/<certNo>) with ZERO PII check
    await page.goto(`${baseUrl}/verify/${certNo}`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#verify-result-card:not(.hidden)');
    assert.equal(await page.textContent('#verify-status-badge'), 'VALID CERTIFICATE');
    assert.equal(await page.textContent('#verify-student-name'), 'Ananya Verma');
    const verifyDom = await page.textContent('main');
    assert.equal(verifyDom.includes('ananya@quizsthal.test'), false, 'Public verification must NEVER expose student email');
    assert.equal(verifyDom.includes('9876501234'), false, 'Public verification must NEVER expose student phone');

    // Admin Revokes Certificate -> Public Verification immediately reflects REVOKED
    await page.goto(`${baseUrl}/admin/`, { waitUntil: 'networkidle' });
    await page.fill('#adm-login-email', 'admin@quizsthal.test');
    await adminLoginAndRevoke(page, certNo);

    await page.goto(`${baseUrl}/verify/${certNo}`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#verify-result-card:not(.hidden)');
    assert.equal(await page.textContent('#verify-status-badge'), 'REVOKED');
    assert.ok((await page.textContent('#verify-revoked-reason')).includes('Audit test revocation'));

    await ctx.close();
    pass('Server-side Quiz Scoring, Auto-Resume, PDF Certificate + QR Generation, Zero-PII Public Verify & Revocation verified');
  }

  // ==================== TEST 3: 30-DAY CHALLENGE ANTI-CHEAT + ROADMAP.SH + RESPONSIVE + ZERO ERRORS ====================
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await attachMockSupabase(ctx, store);
    const page = await ctx.newPage();

    await page.goto(`${baseUrl}/learn/30-days-challenge/`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#rm-roadmap-tree button[data-lesson-id="day-01"]');

    // Anti-cheat: Day 30 must be locked initially
    const day30Locked = await page.getAttribute('#rm-roadmap-tree button[data-lesson-id="day-30"]', 'data-locked');
    assert.equal(day30Locked, 'true', 'Day 30 must be locked before Days 1–29 are completed');
    await page.click('#rm-roadmap-tree button[data-lesson-id="day-30"]');
    assert.ok((await page.textContent('#rm-lesson-reader h2')).includes('Day 1'), 'Clicking locked Day 30 must not bypass Day 1');

    // Complete Day 1 -> Day 2 unlocks!
    await page.click('#rm-practical-check');
    await page.click('input[name="rm-pq-0"][value="1"]');
    await page.click('input[name="rm-pq-1"][value="1"]');
    await page.click('input[name="rm-pq-2"][value="1"]');
    await page.click('#rm-mark-complete-btn');
    await page.waitForTimeout(250);
    const day2LockedAfter = await page.getAttribute('#rm-roadmap-tree button[data-lesson-id="day-02"]', 'data-locked');
    assert.equal(day2LockedAfter, null, 'Day 2 must unlock after genuinely completing Day 1');

    // Verify Computer Basics (18 nodes) & MS Office (24 nodes) lazy-load roadmaps + 404
    await page.goto(`${baseUrl}/learn/computer-basics/`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#rm-roadmap-tree button[data-lesson-id="cb-m7-l1"]');
    assert.equal(await page.locator('#rm-roadmap-tree button[data-lesson-id]').count(), 18, 'Computer Basics must render 18 nodes');

    await page.goto(`${baseUrl}/learn/ms-office/`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#rm-roadmap-tree button[data-lesson-id="mso-cap-1"]');
    assert.equal(await page.locator('#rm-roadmap-tree button[data-lesson-id]').count(), 24, 'MS Office must render 24 nodes');

    const res404 = await page.goto(`${baseUrl}/missing-quizsthal-page`, { waitUntil: 'load' });
    assert.equal(res404.status(), 404, 'Unknown path must return HTTP 404');
    assert.ok((await page.textContent('h1')).includes('Page Not Found'));

    // Check all routes on Desktop & Mobile for zero console/HTTP errors & zero horizontal overflow
    const routes = ['/', '/quiz/', '/learn/', '/learn/computer-basics/', '/learn/30-days-challenge/', '/learn/ms-office/', '/learn/other-courses/', '/learn/course/', '/auth/', '/dashboard/', '/verify/', '/about/', '/contact/', '/privacy/', '/terms/'];
    for (const vp of [{ name: 'Desktop', width: 1280, height: 900 }, { name: 'Mobile', width: 375, height: 812 }]) {
      const rCtx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      await attachMockSupabase(rCtx, store);
      const rPage = await rCtx.newPage();
      const errs = [];
      rPage.on('pageerror', (e) => errs.push(e.message));
      rPage.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
      rPage.on('response', (res) => { if (res.status() >= 400) errs.push(`HTTP ${res.status()} on ${res.url()}`); });

      for (const route of routes) {
        await rPage.goto(`${baseUrl}${route}`, { waitUntil: 'networkidle' });
        const overflow = await rPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
        assert.equal(overflow, false, `${vp.name} overflow on ${route}`);
      }
      assert.equal(errs.length, 0, `${vp.name} errors: ${errs.join('; ')}`);
      await rCtx.close();
    }

    await ctx.close();
    pass('30-Day Challenge Anti-Cheat Lock + All 15 Routes Responsive & Zero Console Error Check verified');
  }

  // ==================== TEST 4: COURSE & YOUTUBE VIDEO CMS + LAZY EMBED + DRAFT ISOLATION + HTML SANDBOX ====================
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await attachMockSupabase(ctx, store);
    const page = await ctx.newPage();

    await page.goto(`${baseUrl}/admin/`, { waitUntil: 'networkidle' });
    await page.fill('#adm-login-email', 'admin@quizsthal.test');
    await page.fill('#adm-login-password', 'AdminPass123');
    await page.click('#adm-login-form button[type="submit"]');
    await page.waitForSelector('#adm-dashboard-view:not(.hidden)');

    await page.click('[data-admin-tab="courses"]');
    await page.waitForSelector('#admin-tab-courses:not(.hidden)');

    // Create unpublished Draft course
    await page.fill('#adm-c-id', 'html-starter');
    await page.fill('#adm-c-title', 'HTML Beginner Track');
    await page.fill('#adm-c-badge', 'HTML5 • Draft');
    await page.click('#adm-course-form button[type="submit"]');
    await page.waitForSelector('#adm-courses-list button[data-open-studio="html-starter"]');

    // Draft course must NOT appear in student /learn/ hub yet
    const stuPage = await ctx.newPage();
    await stuPage.goto(`${baseUrl}/learn/`, { waitUntil: 'networkidle' });
    assert.equal(await stuPage.isVisible('#learn-dynamic-section'), false, 'Unpublished Draft course must stay hidden from /learn/');
    await stuPage.goto(`${baseUrl}/learn/course/?course=html-starter`, { waitUntil: 'networkidle' });
    assert.ok((await stuPage.textContent('#rm-course-title')).includes('Unpublished'), 'Draft course must be blocked for students');

    // Open Admin and student pages with YouTube thumbnail/embed mocked offline
    await page.route('https://i.ytimg.com/**', (r) => r.fulfill({ status: 200, contentType: 'image/png', body: '' }));
    await page.route('https://www.youtube-nocookie.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>YouTube Mock</body></html>' }));
    await stuPage.route('https://i.ytimg.com/**', (r) => r.fulfill({ status: 200, contentType: 'image/png', body: '' }));
    await stuPage.route('https://www.youtube-nocookie.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>YouTube Mock</body></html>' }));

    // Open Studio in Admin, add Module, add Lesson with YouTube URL + HTML Sandbox
    await page.click('button[data-open-studio="html-starter"]');
    await page.waitForSelector('#adm-course-studio:not(.hidden)');
    await page.fill('#adm-mod-title-input', 'Module 1: HTML Basics');
    await page.click('#adm-add-module-form button[type="submit"]');
    await page.waitForSelector('#adm-modules-list button[data-select-mod="0"]');

    await page.click('#adm-new-lesson-btn');
    await page.check('#adm-l-pub');
    await page.fill('#adm-l-id', 'html-m1-l1');
    await page.fill('#adm-l-title', 'Lesson 1: First Web Page');
    await page.fill('#adm-l-yt-url', 'https://youtu.be/dQw4w9WgXcQ');
    assert.ok((await page.textContent('#adm-l-yt-status')).includes('Valid Video ID: dQw4w9WgXcQ'), 'YouTube Video ID validator must match');
    await page.click('#adm-l-yt-preview-btn');
    assert.ok(await page.isVisible('#adm-l-yt-preview-box iframe'), 'Admin Preview Video must mount YouTube embed');

    await page.fill('#adm-l-intro', 'HTML webpages ka skeleton banata hai.');
    await page.check('#adm-l-html');
    await page.fill('#adm-l-starter-html', '<h1>Hello QuizSthal</h1>');
    await page.click('#adm-lesson-form button[type="submit"]');
    await page.waitForTimeout(200);

    // Publish the course -> Student now sees it cleanly with lazy thumbnail first!
    await page.click('button[data-toggle-course-pub="html-starter"]');
    await page.waitForTimeout(200);

    await stuPage.goto(`${baseUrl}/learn/`, { waitUntil: 'networkidle' });
    assert.equal(await stuPage.isVisible('#learn-dynamic-section'), true, 'Published dynamic course must appear on /learn/');
    await stuPage.goto(`${baseUrl}/learn/course/?course=html-starter`, { waitUntil: 'networkidle' });
    await stuPage.waitForSelector('#rm-play-video-btn');
    assert.equal(await stuPage.locator('#rm-video-stage iframe').count(), 0, 'Lazy YouTube: zero iframe before Play click');
    await stuPage.click('#rm-play-video-btn');
    assert.equal(await stuPage.locator('#rm-video-stage iframe').count(), 1, 'Clicking Play mounts YouTube iframe');
    assert.ok((await stuPage.getAttribute('#rm-video-stage iframe', 'src')).includes('youtube-nocookie.com/embed/dQw4w9WgXcQ'));
    assert.equal(await stuPage.locator('#rm-html-preview').count(), 1, 'HTML interactive sandbox must render');

    await ctx.close();
    pass('Course & YouTube CMS, Draft Isolation, Lazy Video Embed & HTML Sandbox verified');
  }

  console.log(`\nAll ${results.length} QuizSthal Playwright E2E suites PASSED!`);
} finally {
  await browser.close();
  server.close();
}

async function adminLoginAndRevoke(page, certNo) {
  await page.fill('#adm-login-password', 'AdminPass123');
  await page.click('#adm-login-form button[type="submit"]');
  await page.waitForSelector('#adm-dashboard-view:not(.hidden)');
  await page.click('[data-admin-tab="certificates"]');
  await page.waitForSelector('#admin-tab-certificates:not(.hidden)');
  page.once('dialog', async (dialog) => dialog.accept('Audit test revocation'));
  await page.click(`button[data-revoke-cert="${certNo}"]`);
  await page.waitForTimeout(200);
}
