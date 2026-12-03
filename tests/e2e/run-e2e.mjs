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
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function launchBrowser() {
  for (const opts of [{ headless: true }, { headless: true, channel: 'chrome' }, { headless: true, channel: 'msedge' }]) {
    try {
      return await chromium.launch(opts);
    } catch {
      // Try next browser channel
    }
  }
  throw new Error('No Chromium, Chrome, or Edge browser available for E2E tests.');
}

const results = [];
function record(name) {
  results.push(name);
  console.log(`  PASS: ${name}`);
}

const { server, baseUrl } = await startStaticServer();
const browser = await launchBrowser();

function createMockCloudStore() {
  return {
    courseBanks: {},
    portalSettings: null,
  };
}

async function attachMockSupabase(context, store = createMockCloudStore()) {
  await context.route('https://*.supabase.co/**', async (route) => {
    const req = route.request();
    const url = req.url();
    const method = req.method().toUpperCase();

    if (url.includes('/auth/v1/token')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          access_token: 'e2e-mock-token',
          refresh_token: 'e2e-mock-refresh',
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          user: { id: 'e2e-admin-uid', email: 'admin@novaquiz.test' },
        }),
      });
      return;
    }
    if (url.includes('/rest/v1/admin_users')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ user_id: 'e2e-admin-uid' }]),
      });
      return;
    }
    if (url.includes('/rest/v1/course_banks')) {
      if (method === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(Object.values(store.courseBanks)),
        });
        return;
      }
      if (method === 'POST') {
        const body = JSON.parse(req.postData() || '{}');
        const row = Array.isArray(body) ? body[0] : body;
        if (row && row.course_id) {
          store.courseBanks[row.course_id] = {
            course_id: row.course_id,
            questions: row.questions || [],
            active_date: row.active_date || '',
            updated_at: row.updated_at || new Date().toISOString(),
          };
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([store.courseBanks[row.course_id]]),
        });
        return;
      }
    }
    if (url.includes('/rest/v1/portal_settings')) {
      if (method === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(store.portalSettings ? [store.portalSettings] : []),
        });
        return;
      }
      if (method === 'POST') {
        const body = JSON.parse(req.postData() || '{}');
        const row = Array.isArray(body) ? body[0] : body;
        store.portalSettings = {
          id: 'default',
          settings: (row && row.settings) || {},
          updated_at: (row && row.updated_at) || new Date().toISOString(),
        };
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([store.portalSettings]),
        });
        return;
      }
    }
    if (url.includes('/rest/v1/quiz_attempts')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
      return;
    }
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, attempt: { id: 'e2e-stub-id' } }),
    });
  });
}

try {
  // ==================== TEST 1: INTERRUPTION, AUTO-RESUME, PAUSE CARD & BACK GUARD ====================
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await attachMockSupabase(context);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
    await page.fill('#reg-name', 'Aarav Sharma');
    await page.fill('#reg-phone', '9876543210');
    await page.click('#btn-start-quiz');

    await page.waitForSelector('#view-student-quiz:not(.hidden)');

    // Answer Q1, Q2, Q3 and mark Q3 for review
    await page.click('[data-option-idx="0"]');
    await page.click('#quiz-next-btn');
    await page.click('[data-option-idx="2"]');
    await page.click('#quiz-next-btn');
    await page.click('[data-option-idx="1"]');
    await page.click('#quiz-mark-review-btn');

    await page.waitForTimeout(1500);
    const timerBeforeReload = await page.textContent('#quiz-timer-display');
    const progressBeforeReload = await page.textContent('#quiz-progress-text');

    // Simulate page reload (phone call / app switch / browser refresh)
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('#view-student-quiz:not(.hidden)');

    assert.equal(await page.isVisible('#header-student-pill'), true, 'Student should remain signed in after reload');
    assert.equal(await page.textContent('#quiz-progress-text'), progressBeforeReload, 'Should restore exact question index');
    assert.equal(await page.textContent('#palette-answered-count'), '3/50 Answered • 1 Marked', 'Should restore 3 answers & 1 marked');
    assert.equal(await page.getAttribute('[data-option-idx="1"]', 'aria-pressed'), 'true', 'Selected option on Q3 must remain selected');
    assert.notEqual(await page.textContent('#quiz-timer-display'), '30:00', 'Timer should restore remaining time');
    assert.ok(timerBeforeReload, 'Captured timer before reload');

    // Simulate browser Back button while quiz is active
    await page.goBack();
    await page.waitForTimeout(300);
    assert.equal(await page.isVisible('#view-student-quiz'), true, 'Back button must not drop student out of active quiz');
    assert.equal(await page.isVisible('#quiz-back-guard-alert'), true, 'Back guard banner should appear');
    assert.equal(await page.textContent('#palette-answered-count'), '3/50 Answered • 1 Marked', 'Answers must remain intact after Back press');
    await page.click('#quiz-back-dismiss-btn');

    // Pause & Save -> Resume Unfinished Quiz Card on Home -> Resume
    await page.click('#quiz-pause-btn');
    await page.waitForSelector('#resume-quiz-banner:not(.hidden)');
    await page.click('#btn-resume-quiz');
    await page.waitForSelector('#view-student-quiz:not(.hidden)');
    assert.equal(await page.textContent('#palette-answered-count'), '3/50 Answered • 1 Marked', 'Resume card should restore all progress');

    assert.equal(errors.length, 0, `Console/page errors found: ${errors.join('; ')}`);
    await context.close();
    record('Interruption Test: reload + browser Back guard + Pause/Resume card restores session, answers, marked flags, and timer');
  }

  // ==================== TEST 2: FULL SUBMISSION -> CERTIFICATE -> DAILY ACTIVITY -> LOGOUT -> ADMIN ====================
  {
    const cloudStore = createMockCloudStore();
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
    await attachMockSupabase(context, cloudStore);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
    await page.fill('#reg-name', 'Priya Verma');
    await page.fill('#reg-phone', '9123456780');
    await page.click('#btn-start-quiz');
    await page.waitForSelector('#view-student-quiz:not(.hidden)');

    // Answer first 5 questions and submit
    for (let i = 0; i < 5; i += 1) {
      await page.click('[data-option-idx="0"]');
      if (i < 4) await page.click('#quiz-next-btn');
    }
    await page.click('#quiz-submit-top-btn');
    await page.waitForSelector('#confirm-modal:not(.hidden)');
    await page.click('#confirm-ok-btn');

    await page.waitForSelector('#view-student-result:not(.hidden)');
    assert.ok((await page.textContent('#res-score')).includes('/ 50'), 'Result page should display score out of 50');
    assert.equal(await page.locator('#result-topic-breakdown > div').count(), 5, 'Topic breakdown should show all 5 topics');
    assert.equal(await page.locator('#result-review-list > div').count(), 50, 'Answer review should list all 50 questions');

    // Open NovaQuiz Certificate modal
    await page.click('#res-certificate-btn');
    await page.waitForSelector('#certificate-modal:not(.hidden)');
    assert.equal(await page.textContent('#cert-student-name'), 'Priya Verma');
    assert.ok((await page.textContent('#cert-id-badge')).includes('NQ-'), 'Certificate ID must be shown');
    await page.click('#cert-close-btn');

    // Verify Daily Activity Dashboard updates immediately
    await page.click('#res-activity-btn');
    await page.waitForSelector('#view-student-activity:not(.hidden)');
    assert.equal(await page.textContent('#act-today-quizzes'), '1', 'Today quizzes count should update to 1');
    assert.equal(await page.textContent('#act-today-questions'), '50', 'Today questions practiced should update to 50');
    assert.equal(await page.textContent('#act-streak-count'), '1 Day', 'Daily streak should update to 1 Day');
    assert.equal(await page.locator('#act-calendar-grid > div').count(), 14, '14-day calendar should render 14 cells');
    assert.equal(await page.locator('#act-history-list button[data-act-cert]').count(), 1, 'History log should have certificate button');

    // Logout Test -> session clears cleanly while saved history remains when signing back in
    await page.click('#header-student-logout-btn');
    await page.waitForSelector('#view-student-register:not(.hidden)');
    assert.equal(await page.isVisible('#header-student-pill'), false, 'Header student badge should hide after logout');
    assert.equal(await page.isVisible('#student-guest-fields'), true, 'Registration fields should reappear after logout');

    // Sign back in via Activity Gate with same mobile number -> history preserved!
    await page.click('#nav-activity-btn');
    await page.waitForSelector('#activity-guest-gate:not(.hidden)');
    await page.fill('#act-signin-name', 'Priya Verma');
    await page.fill('#act-signin-phone', '9123456780');
    await page.click('#activity-signin-form button[type="submit"]');
    await page.waitForSelector('#activity-dashboard-content:not(.hidden)');
    assert.equal(await page.textContent('#act-today-quizzes'), '1', 'Submitted quiz history must remain preserved after logout/login');

    // Admin Supabase Login, Question Export & Daily Analytics CSV Export (no Local Passcode toggle)
    await page.click('#nav-admin-btn');
    await page.waitForSelector('#view-admin-login:not(.hidden)');
    assert.equal(await page.locator('#admin-local-login-form').count(), 0, 'Local passcode form must be removed');
    assert.equal(await page.inputValue('#admin-supa-email'), '', 'Admin email must not be prefilled');
    assert.equal(await page.inputValue('#admin-supa-password'), '', 'Admin password must not be prefilled');
    await page.fill('#admin-supa-email', 'admin@novaquiz.test');
    await page.fill('#admin-supa-password', 'E2EMockPass1');
    await page.click('#admin-supabase-login-form button[type="submit"]');
    await page.waitForSelector('#view-admin-dashboard:not(.hidden)');

    await page.click('[data-admin-tab="questions"]');
    await page.waitForSelector('#admin-tab-questions:not(.hidden)');
    const [qDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.click('#btn-export-questions'),
    ]);
    assert.equal(qDownload.suggestedFilename(), 'novaquiz_it_questions.json');

    // Dynamic 100-question JSON upload test on Soft Skills
    await page.selectOption('#admin-course-selector', 'soft');
    const mock100 = Array.from({ length: 100 }, (_, i) => ({
      topic: 'Basics',
      prompt: `Dynamic Soft Q${i + 1}?`,
      choices: ['Opt 1', 'Opt 2', 'Opt 3', 'Opt 4'],
      correctIndex: i % 4,
    }));
    await page.setInputFiles('#input-import-questions', {
      name: 'soft_100.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(mock100), 'utf8'),
    });
    await page.waitForTimeout(200);

    // Direct card upload for Sample Tailoring (25 questions) + verify cloud sync across fresh student device
    const mockTailoring25 = Array.from({ length: 25 }, (_, i) => ({
      topic: 'Tailoring Basics',
      prompt: `Tailoring Q${i + 1}?`,
      choices: ['A', 'B', 'C', 'D'],
      correctIndex: i % 4,
    }));
    await page.setInputFiles('input[data-course-import="tailoring"]', {
      name: 'tailoring_25.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(mockTailoring25), 'utf8'),
    });
    await page.waitForTimeout(250);
    assert.equal(cloudStore.courseBanks.soft.questions.length, 100, 'Soft Skills bank must sync to Supabase store');
    assert.equal(cloudStore.courseBanks.tailoring.questions.length, 25, 'Sample Tailoring bank must sync to Supabase store');

    // Fresh student browser (empty localStorage) must automatically receive Soft Skills & Tailoring from cloud
    const freshStudentCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await attachMockSupabase(freshStudentCtx, cloudStore);
    const freshStudentPage = await freshStudentCtx.newPage();
    await freshStudentPage.goto(`${baseUrl}/?course=soft#start`, { waitUntil: 'networkidle' });
    assert.equal(await freshStudentPage.textContent('#info-q-count'), '100', 'Fresh student device must see 100 Soft Skills questions');
    assert.equal(await freshStudentPage.isVisible('#empty-quiz-notice'), false, 'Empty course warning must stay hidden after cloud sync');
    await freshStudentPage.selectOption('#reg-course', 'tailoring');
    assert.equal(await freshStudentPage.textContent('#info-q-count'), '25', 'Fresh student device must see 25 Sample Tailoring questions');
    assert.equal(await freshStudentPage.isVisible('#empty-quiz-notice'), false, 'Tailoring empty notice must stay hidden after cloud sync');
    await freshStudentCtx.close();

    // Verify dynamic 100-question quiz on same browser
    await page.click('#admin-logout-btn');
    await page.waitForSelector('#view-student-register:not(.hidden)');
    await page.selectOption('#reg-course', 'soft');
    assert.equal(await page.textContent('#info-q-count'), '100', 'Student panel should dynamically display 100 questions');
    assert.equal(await page.textContent('#reg-quiz-summary'), '100 Questions • 30 Mins');
    await page.click('#btn-start-quiz');
    await page.waitForSelector('#view-student-quiz:not(.hidden)');
    assert.equal(await page.locator('#quiz-palette-grid button').count(), 100, 'Active quiz palette should render all 100 uploaded questions');
    await page.click('#header-student-logout-btn');
    await page.waitForSelector('#confirm-modal:not(.hidden)');
    await page.click('#confirm-ok-btn');
    await page.click('#nav-admin-btn');
    await page.fill('#admin-supa-email', 'admin@novaquiz.test');
    await page.fill('#admin-supa-password', 'E2EMockPass1');
    await page.click('#admin-supabase-login-form button[type="submit"]');
    await page.waitForSelector('#view-admin-dashboard:not(.hidden)');

    await page.click('[data-admin-tab="results"]');
    await page.waitForSelector('#admin-tab-results:not(.hidden)');
    assert.equal(await page.textContent('#admin-stat-active-students'), '1');
    await page.selectOption('#r-filter-date', 'today');
    assert.equal(await page.textContent('#admin-stat-attempts'), '1');

    const [csvDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.click('#btn-export-csv'),
    ]);
    assert.match(csvDownload.suggestedFilename(), /^novaquiz_student_results_\d{4}-\d{2}-\d{2}\.csv$/);

    assert.equal(errors.length, 0, `Console/page errors found: ${errors.join('; ')}`);
    await context.close();
    record('Full Student Flow, Certificate, Daily Activity, Logout, Admin Cloud Sync & Exports verified');
  }

  // ==================== TEST 3: LEGACY LOCALSTORAGE MIGRATION IN BROWSER ====================
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await attachMockSupabase(context);
    const page = await context.newPage();
    await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
    await page.evaluate(() => {
      localStorage.clear();
      localStorage.setItem('rmbjs_quiz_github_v3', JSON.stringify({
        settings: { centerName: 'RMBJS Computer Training Center', timerMinutes: 30, passPercent: 40, questionsPerQuiz: 50 },
        selectedCourse: 'it',
        activeDate: '2026-12-02',
        attempts: [
          { id: 'legacy_1', studentName: 'Kiran Rao', phone: '9999988888', course: 'IT Skills', score: 35, total: 50, percentage: 70, passed: true, submittedAt: '2 Dec 2026', answers: [] },
        ],
      }));
    });
    await page.reload({ waitUntil: 'networkidle' });
    const migratedState = await page.evaluate(() => JSON.parse(localStorage.getItem('novaquiz_app_state_v1') || 'null'));
    assert.ok(migratedState, 'novaquiz_app_state_v1 must exist after migration');
    assert.equal(migratedState.attempts.length, 1);
    assert.equal(migratedState.attempts[0].studentName, 'Kiran Rao');
    await context.close();
    record('Legacy rmbjs_quiz_github_v3 -> novaquiz_app_state_v1 browser migration verified');
  }

  // ==================== TEST 4: MULTI-PAGE, RESPONSIVE (DESKTOP & MOBILE) & ZERO CONSOLE ERRORS ====================
  {
    const routes = [
      '/',
      '/it-skills-quiz/',
      '/soft-skills-quiz/',
      '/sample-tailoring-quiz/',
      '/study-guide/',
      '/404.html',
    ];
    const viewports = [
      { name: 'Desktop', width: 1280, height: 900 },
      { name: 'Mobile', width: 375, height: 812 },
    ];

    for (const vp of viewports) {
      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      await attachMockSupabase(context);
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (err) => errors.push(err.message));
      page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(msg.text());
      });
      page.on('response', (res) => {
        if (res.status() >= 400) errors.push(`HTTP ${res.status()} on ${res.url()}`);
      });

      for (const route of routes) {
        await page.goto(`${baseUrl}${route}`, { waitUntil: 'networkidle' });
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
        assert.equal(overflow, false, `${vp.name} horizontal overflow detected on ${route}`);
      }

      assert.equal(errors.length, 0, `${vp.name} errors: ${errors.join('; ')}`);
      await context.close();
      record(`Responsive & Zero Console Error check passed on all ${routes.length} routes at ${vp.name} (${vp.width}x${vp.height})`);
    }

    // Verify unknown path returns HTTP 404 with custom NovaQuiz 404 content
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    const res = await page.goto(`${baseUrl}/missing-route-check`, { waitUntil: 'load' });
    assert.equal(res.status(), 404, 'Unknown path should return HTTP 404');
    assert.ok((await page.textContent('h1')).includes('Page Not Found'));
    await context.close();
    record('404 fallback behavior verified');
  }

  console.log(`\nAll ${results.length} Playwright E2E test suites PASSED!`);
} finally {
  await browser.close();
  server.close();
}
