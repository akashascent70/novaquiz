import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Core = require('../../assets/js/novaquiz-core.js');
const IT_QUESTIONS = require('../../assets/js/novaquiz-questions-it.js');

function createMockStorage(initialEntries = {}) {
  const map = new Map(Object.entries(initialEntries));
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    },
    removeItem(k) {
      map.delete(k);
    },
  };
}

test('IT Skills question bank preserves all 50 valid bilingual questions', () => {
  assert.equal(IT_QUESTIONS.length, 50);
  const topics = new Set();
  IT_QUESTIONS.forEach((q, idx) => {
    assert.ok(q.id, `Question ${idx + 1} missing id`);
    assert.ok(q.prompt && q.prompt.length > 5, `Question ${idx + 1} missing prompt`);
    assert.equal(Array.isArray(q.choices) && q.choices.length, 4, `Question ${idx + 1} must have 4 choices`);
    assert.ok(Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex <= 3);
    topics.add(q.topic);
  });
  assert.equal(topics.size, 5);
});

test('evaluateQuizAttempt calculates score, percentage, pass/fail, and topic breakdown accurately', () => {
  const sampleQs = [
    { id: 'q1', topic: 'Basics', prompt: 'P1', choices: ['A', 'B', 'C', 'D'], correctIndex: 0 },
    { id: 'q2', topic: 'Basics', prompt: 'P2', choices: ['A', 'B', 'C', 'D'], correctIndex: 1 },
    { id: 'q3', topic: 'Office', prompt: 'P3', choices: ['A', 'B', 'C', 'D'], correctIndex: 2 },
    { id: 'q4', topic: 'Office', prompt: 'P4', choices: ['A', 'B', 'C', 'D'], correctIndex: 3 },
    { id: 'q5', topic: 'Net', prompt: 'P5', choices: ['A', 'B', 'C', 'D'], correctIndex: 0 },
  ];

  // 2/5 = 40% -> PASS when passPercent = 40
  const passAttempt = Core.evaluateQuizAttempt({
    student: { name: 'Asha Devi', phone: '9876543210' },
    courseId: 'it',
    questions: sampleQs,
    answers: [0, 0, 2, null, 1],
    markedForReview: [false, true, false, false, false],
    passPercent: 40,
    totalSeconds: 1800,
    remainingSeconds: 1500,
    now: new Date('2026-12-03T10:15:00+05:30'),
  });

  assert.equal(passAttempt.score, 2);
  assert.equal(passAttempt.total, 5);
  assert.equal(passAttempt.percentage, 40);
  assert.equal(passAttempt.passed, true);
  assert.equal(passAttempt.durationSeconds, 300);
  assert.equal(passAttempt.answers[1].marked, true);
  assert.equal(passAttempt.topicBreakdown.length, 3);
  assert.deepEqual(
    passAttempt.topicBreakdown.find((t) => t.topic === 'Basics'),
    { topic: 'Basics', correct: 1, total: 2, percentage: 50 }
  );

  // 1/5 = 20% -> FAIL when passPercent = 40
  const failAttempt = Core.evaluateQuizAttempt({
    student: { name: 'Asha Devi', phone: '9876543210' },
    courseId: 'it',
    questions: sampleQs,
    answers: [0, 0, 0, 0, 1],
    markedForReview: [],
    passPercent: 40,
    totalSeconds: 600,
    remainingSeconds: 0,
  });
  assert.equal(failAttempt.score, 1);
  assert.equal(failAttempt.percentage, 20);
  assert.equal(failAttempt.passed, false);
  assert.equal(failAttempt.durationSeconds, 600);
});

test('tickActiveQuizTimer decrements remaining seconds and signals expiry at 0', () => {
  const quiz = Core.createActiveQuizState({
    student: { name: 'Ravi', phone: '9988776655' },
    courseId: 'it',
    questionPool: IT_QUESTIONS.slice(0, 5),
    settings: { questionsPerQuiz: 5, timerMinutes: 1, shuffleQuestions: false },
    now: 1000,
  });
  assert.equal(quiz.remainingSeconds, 60);

  let current = { ...quiz, remainingSeconds: 2 };
  let step1 = Core.tickActiveQuizTimer(current, 2000);
  assert.equal(step1.activeQuiz.remainingSeconds, 1);
  assert.equal(step1.expired, false);
  assert.equal(step1.activeQuiz.lastSavedTimestamp, 2000);

  let step2 = Core.tickActiveQuizTimer(step1.activeQuiz, 3000);
  assert.equal(step2.activeQuiz.remainingSeconds, 0);
  assert.equal(step2.expired, true);
});

test('storage migration preserves attempts and course banks from rmbjs_quiz_github_v3 to novaquiz_app_state_v1 without leaking adminPin', () => {
  const legacyPayload = {
    settings: {
      centerName: 'RMBJS Computer Training Center',
      timerMinutes: 25,
      passPercent: 50,
      questionsPerQuiz: 20,
      adminPin: 'legacySecret',
      shuffleQuestions: false,
      autoResetNextDay: true,
      cloudSyncUrl: 'https://script.google.com/macros/s/old/exec',
    },
    selectedCourse: 'soft',
    activeDate: '2026-12-01',
    courseBanks: {
      it: IT_QUESTIONS.slice(0, 3),
      soft: [{ id: 's1', topic: 'Comm', prompt: 'Soft Q1?', choices: ['A', 'B', 'C', 'D'], correctIndex: 1 }],
      tailoring: [],
    },
    attempts: [
      {
        id: 'att_101',
        studentName: 'Meena Kumari',
        phone: '9123456789',
        course: 'IT Skills',
        score: 2,
        total: 3,
        percentage: 67,
        passed: true,
        submittedAt: '2 Dec 2026, 4:00 pm',
        answers: [],
      },
    ],
  };

  const storage = createMockStorage({
    [Core.LEGACY_STORAGE_KEY]: JSON.stringify(legacyPayload),
  });

  const { state, migrated } = Core.loadOrMigrateState(storage, IT_QUESTIONS, '2026-12-03');
  assert.equal(migrated, true);
  assert.equal(state.migratedFrom, Core.LEGACY_STORAGE_KEY);
  assert.equal(state.selectedCourse, 'soft');
  assert.equal(state.courseBanks.it.length, 3);
  assert.equal(state.courseBanks.soft.length, 1);
  assert.equal(state.attempts.length, 1);
  assert.equal(state.attempts[0].studentName, 'Meena Kumari');
  assert.equal(state.attempts[0].courseId, 'it');
  assert.equal('adminPin' in state.settings, false);
  assert.equal('cloudSyncUrl' in state.settings, false);
  assert.ok(storage.getItem(Core.STORAGE_KEY), 'novaquiz_app_state_v1 should be written');
});

test('applyNextDayAutoReset clears question banks when enabled while preserving student results and sessions', () => {
  const initial = Core.createInitialState(IT_QUESTIONS, '2026-12-02');
  initial.settings.autoResetNextDay = true;
  initial.studentSession = { name: 'Sohan', phone: '9876543210', loggedInAt: '2026-12-02T10:00:00Z' };
  initial.attempts.push({
    id: 'att_prev',
    studentName: 'Sohan',
    phone: '9876543210',
    courseId: 'it',
    course: 'IT Skills',
    score: 40,
    total: 50,
    percentage: 80,
    passed: true,
    durationSeconds: 900,
    submittedDate: '2026-12-02',
    submittedIso: '2026-12-02T11:00:00.000Z',
    submittedAt: '2 Dec 2026',
    answers: [],
  });

  // Same day -> no reset
  const sameDay = Core.applyNextDayAutoReset(initial, '2026-12-02');
  assert.equal(sameDay.didReset, false);
  assert.equal(sameDay.state.courseBanks.it.length, 50);

  // Next day -> question banks clear, student attempts & session remain intact
  const nextDay = Core.applyNextDayAutoReset(initial, '2026-12-03');
  assert.equal(nextDay.didReset, true);
  assert.equal(nextDay.state.activeDate, '2026-12-03');
  assert.equal(nextDay.state.courseBanks.it.length, 0);
  assert.equal(nextDay.state.questions.length, 0);
  assert.equal(nextDay.state.attempts.length, 1);
  assert.equal(nextDay.state.attempts[0].id, 'att_prev');
  assert.equal(nextDay.state.studentSession.phone, '9876543210');
});

test('daily streak and student activity summary aggregate today stats and multi-day streaks accurately', () => {
  const attempts = [
    { id: 'a1', studentName: 'Priya', phone: '9000000001', courseId: 'it', course: 'IT Skills', score: 8, total: 10, percentage: 80, passed: true, durationSeconds: 120, submittedDate: '2026-12-01', submittedIso: '2026-12-01T10:00:00Z', submittedAt: '1 Dec' },
    { id: 'a2', studentName: 'Priya', phone: '9000000001', courseId: 'it', course: 'IT Skills', score: 9, total: 10, percentage: 90, passed: true, durationSeconds: 180, submittedDate: '2026-12-02', submittedIso: '2026-12-02T10:00:00Z', submittedAt: '2 Dec' },
    { id: 'a3', studentName: 'Priya', phone: '9000000001', courseId: 'it', course: 'IT Skills', score: 10, total: 10, percentage: 100, passed: true, durationSeconds: 150, submittedDate: '2026-12-03', submittedIso: '2026-12-03T09:00:00Z', submittedAt: '3 Dec 9am' },
    { id: 'a4', studentName: 'Priya', phone: '9000000001', courseId: 'soft', course: 'Soft Skills', score: 6, total: 10, percentage: 60, passed: true, durationSeconds: 90, submittedDate: '2026-12-03', submittedIso: '2026-12-03T11:00:00Z', submittedAt: '3 Dec 11am' },
    { id: 'other', studentName: 'Other', phone: '9000000002', courseId: 'it', course: 'IT Skills', score: 1, total: 10, percentage: 10, passed: false, durationSeconds: 50, submittedDate: '2026-12-03', submittedIso: '2026-12-03T12:00:00Z', submittedAt: '3 Dec 12pm' },
  ];

  const summary = Core.computeStudentActivitySummary(attempts, '9000000001', '2026-12-03', 14);
  assert.equal(summary.streak.currentStreak, 3);
  assert.equal(summary.streak.longestStreak, 3);
  assert.equal(summary.streak.hasCompletedToday, true);
  assert.equal(summary.todayStats.quizzesCompleted, 2);
  assert.equal(summary.todayStats.questionsPracticed, 20);
  assert.equal(summary.todayStats.averageScorePercent, 80);
  assert.equal(summary.todayStats.timeSpentSeconds, 240);
  assert.equal(summary.calendar.length, 14);
  assert.equal(summary.historyByDate.length, 3);

  // Admin analytics filter for Today across all students
  const todayFiltered = Core.filterAdminAttempts(attempts, { dateFilter: 'today', todayStr: '2026-12-03', courseFilter: 'All', statusFilter: 'All' });
  const adminStats = Core.computeAdminAnalytics(todayFiltered);
  assert.equal(adminStats.activeStudents, 2);
  assert.equal(adminStats.totalAttempts, 3);
  assert.equal(adminStats.passRatePercent, 67);
});

test('validateAndParseQuestionsImport validates schema strictly and supports legacy field aliases', () => {
  const validJson = JSON.stringify([
    { prompt: 'Q1?', choices: ['A', 'B', 'C', 'D'], correctIndex: 2, topic: 'MS Office' },
    { question: 'Q2?', options: ['1', '2', '3', '4'], answer: 0 },
  ]);
  const good = Core.validateAndParseQuestionsImport(validJson);
  assert.equal(good.ok, true);
  assert.equal(good.strictOk, true);
  assert.equal(good.validCount, 2);
  assert.equal(good.invalidCount, 0);

  const mixedJson = JSON.stringify([
    { prompt: 'Bad choices', choices: ['Only two', 'Items'], correctIndex: 0 },
    { prompt: 'Bad index', choices: ['A', 'B', 'C', 'D'], correctIndex: 5 },
  ]);
  const bad = Core.validateAndParseQuestionsImport(mixedJson);
  assert.equal(bad.ok, false);
  assert.equal(bad.validCount, 0);
  assert.equal(bad.invalidCount, 2);

  const nonArray = Core.validateAndParseQuestionsImport('{"prompt": "not array"}');
  assert.equal(nonArray.ok, false);
});

test('salted SHA-256 passcode hashing verifies valid passcodes and rejects wrong ones', async () => {
  const record1 = await Core.hashPasscode('nova-admin-2026');
  const record2 = await Core.hashPasscode('nova-admin-2026');
  assert.notEqual(record1.salt, record2.salt);
  assert.notEqual(record1.hash, record2.hash);
  assert.equal(await Core.verifyPasscode('nova-admin-2026', record1), true);
  assert.equal(await Core.verifyPasscode('wrong-pass', record1), false);
});

test('buildResultsCsv formats and escapes CSV cells cleanly', () => {
  const csv = Core.buildResultsCsv([
    {
      id: 'NQ-1',
      studentName: 'Amit "Kumar"',
      phone: '9876543210',
      courseId: 'it',
      course: 'IT Skills',
      score: 40,
      total: 50,
      percentage: 80,
      passed: true,
      durationSeconds: 620,
      submittedDate: '2026-12-03',
      submittedAt: '3 Dec 2026, 1:00 pm',
    },
  ]);
  const lines = csv.split('\n');
  assert.equal(lines.length, 2);
  assert.ok(lines[0].startsWith('Attempt ID,Student Name,Mobile Number'));
  assert.ok(lines[1].includes('"Amit ""Kumar"""'));
  assert.ok(lines[1].includes('"PASS"'));
});

test('dynamic question count supports 100+ uploaded questions and upgrades v1 50-cap cleanly', () => {
  const pool100 = Array.from({ length: 100 }, (_, i) => ({
    id: `dyn_${i + 1}`,
    topic: 'Basics',
    prompt: `Dynamic Question ${i + 1}?`,
    choices: ['A', 'B', 'C', 'D'],
    correctIndex: i % 4,
  }));

  assert.equal(Core.getEffectiveQuestionCount({ questionsPerQuiz: 0 }, 100), 100);
  assert.equal(Core.getEffectiveQuestionCount({ questionsPerQuiz: 0 }, 17), 17);
  assert.equal(Core.getEffectiveQuestionCount({ questionsPerQuiz: 30 }, 100), 30);

  const quiz100 = Core.createActiveQuizState({
    student: { name: 'Riya', phone: '9876543210' },
    courseId: 'soft',
    questionPool: pool100,
    settings: { questionsPerQuiz: 0, timerMinutes: 30, shuffleQuestions: false },
  });
  assert.equal(quiz100.questions.length, 100);

  const storage = createMockStorage({
    [Core.STORAGE_KEY]: JSON.stringify({
      schemaVersion: 1,
      settings: { questionsPerQuiz: 50, timerMinutes: 30, passPercent: 40 },
      selectedCourse: 'soft',
      activeDate: '2026-12-03',
      courseBanks: { it: IT_QUESTIONS, soft: pool100, tailoring: [] },
      attempts: [],
    }),
  });
  const { state } = Core.loadOrMigrateState(storage, IT_QUESTIONS, '2026-12-03');
  assert.equal(state.schemaVersion, 2);
  assert.equal(state.settings.questionsPerQuiz, 0);
  assert.equal(Core.getEffectiveQuestionCount(state.settings, state.questions.length), 100);
});

test('import parser supports UTF-8 BOM and object-wrapped question arrays', () => {
  const wrapped = '\uFEFF' + JSON.stringify({
    questions: [
      { topic: 'Soft Skills', prompt: 'Active listening means?', choices: ['A', 'B', 'C', 'D'], correctIndex: 1 },
    ],
  });
  const parsed = Core.validateAndParseQuestionsImport(wrapped);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.validCount, 1);
  assert.equal(parsed.questions[0].topic, 'Soft Skills');
});

test('applyCloudSyncPayload populates fresh student browser across all courses while protecting newer offline edits', () => {
  const freshStudent = Core.createInitialState(IT_QUESTIONS, '2026-12-03');
  freshStudent.settings.supabaseUrl = 'https://example.supabase.co';
  freshStudent.settings.supabaseAnonKey = 'pub-key';
  freshStudent.selectedCourse = 'soft';
  freshStudent.questions = [];

  const softQs = [
    { id: 's1', topic: 'Communication', prompt: 'Q1?', choices: ['A', 'B', 'C', 'D'], correctIndex: 0 },
    { id: 's2', topic: 'Teamwork', prompt: 'Q2?', choices: ['A', 'B', 'C', 'D'], correctIndex: 2 },
  ];
  const tailorQs = [
    { id: 't1', topic: 'Stitching', prompt: 'T1?', choices: ['A', 'B', 'C', 'D'], correctIndex: 3 },
  ];

  const merged1 = Core.applyCloudSyncPayload(freshStudent, {
    banksByCourse: {
      soft: { questions: softQs, activeDate: '2026-12-03', updatedAt: '2026-12-03T10:00:00Z' },
      tailoring: { questions: tailorQs, activeDate: '2026-12-03', updatedAt: '2026-12-03T10:00:00Z' },
    },
    portalSettings: {
      settings: { timerMinutes: 45, passPercent: 50, questionsPerQuiz: 0, shuffleQuestions: false },
      updatedAt: '2026-12-03T10:00:00Z',
    },
  });

  assert.equal(merged1.changed, true);
  assert.equal(merged1.state.courseBanks.soft.length, 2);
  assert.equal(merged1.state.courseBanks.tailoring.length, 1);
  assert.equal(merged1.state.questions.length, 2);
  assert.equal(merged1.state.settings.timerMinutes, 45);
  assert.equal(merged1.state.settings.supabaseUrl, 'https://example.supabase.co');
  assert.equal(merged1.state.settings.supabaseAnonKey, 'pub-key');

  // Protect newer local edit against stale remote payload
  merged1.state.bankUpdatedAt.soft = '2026-12-03T12:00:00Z';
  const merged2 = Core.applyCloudSyncPayload(merged1.state, {
    banksByCourse: {
      soft: { questions: [], activeDate: '2026-12-03', updatedAt: '2026-12-03T11:00:00Z' },
    },
  });
  assert.equal(merged2.changed, false);
  assert.equal(merged2.state.courseBanks.soft.length, 2);
});

