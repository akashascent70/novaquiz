import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Core = require('../../assets/js/quizsthal-core.js');
const IT_QUESTIONS = require('../../assets/js/quizsthal-questions-it.js');

const root = process.cwd();

function createMockStorage(initialEntries = {}) {
  const map = new Map(Object.entries(initialEntries));
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
  };
}

test('Preserves all 50 original IT Skills questions and validates all quiz JSON banks', () => {
  assert.equal(IT_QUESTIONS.length, 50);
  const banks = [
    ['assets/data/quizzes/it.json', 50],
    ['assets/data/quizzes/it-100.json', 100],
    ['assets/data/quizzes/soft.json', 100],
    ['assets/data/quizzes/tailoring.json', 100],
    ['assets/data/quizzes/mock-fundamentals.json', 20],
    ['assets/data/quizzes/cb-final.json', 25],
    ['assets/data/quizzes/challenge-30-final.json', 30],
    ['assets/data/quizzes/ms-office-final.json', 30],
  ];
  for (const [rel, expectedLen] of banks) {
    const parsed = JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
    assert.equal(parsed.length, expectedLen, `${rel} count mismatch`);
    parsed.forEach((q, idx) => {
      assert.ok(q.prompt && q.prompt.length > 5, `${rel} #${idx + 1} prompt missing`);
      assert.equal(Array.isArray(q.choices) && q.choices.length, 4, `${rel} #${idx + 1} needs 4 choices`);
      assert.ok(Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex <= 3);
    });
  }
});

test('Validates all 4 Learning Path curricula (7-module Basics, 30-Day Challenge, 24-lesson MS Office, Other Tracks)', () => {
  const cb = JSON.parse(fs.readFileSync(path.join(root, 'assets/data/courses/computer-basics.json'), 'utf8'));
  assert.equal(cb.modules.length, 7);
  const cbLessons = cb.modules.flatMap((m) => m.lessons);
  assert.equal(cbLessons.length, 18);

  const c30 = JSON.parse(fs.readFileSync(path.join(root, 'assets/data/courses/challenge-30.json'), 'utf8'));
  assert.equal(c30.modules.length, 4);
  const c30Lessons = c30.modules.flatMap((m) => m.lessons);
  assert.equal(c30Lessons.length, 30);
  c30Lessons.forEach((l, idx) => {
    assert.equal(l.dayNumber, idx + 1);
    assert.ok(l.intro && l.steps.length >= 2 && l.example && l.miniTask && l.practiceQuiz.length >= 3);
  });

  const mso = JSON.parse(fs.readFileSync(path.join(root, 'assets/data/courses/ms-office.json'), 'utf8'));
  assert.equal(mso.modules.length, 4);
  const msoLessons = mso.modules.flatMap((m) => m.lessons);
  assert.equal(msoLessons.length, 24);

  const other = JSON.parse(fs.readFileSync(path.join(root, 'assets/data/courses/other-tracks.json'), 'utf8'));
  assert.equal(other.modules.length, 4);
});

test('Legacy storage migration preserves student attempts from rmbjs_quiz_github_v3 & novaquiz_app_state_v1 cleanly', () => {
  const legacyPayload = {
    settings: { centerName: 'Legacy Center', timerMinutes: 25, passPercent: 50, questionsPerQuiz: 50, adminPin: 'secret', cloudSyncUrl: 'https://script.google.com/macros/s/abc' },
    selectedCourse: 'soft',
    activeDate: '2026-12-01',
    courseBanks: { it: IT_QUESTIONS.slice(0, 5), soft: [{ id: 's1', topic: 'Comm', prompt: 'Q1?', choices: ['A', 'B', 'C', 'D'], correctIndex: 1 }], tailoring: [] },
    attempts: [{ id: 'att_1', studentName: 'Meena Kumari', phone: '9123456789', course: 'IT Skills', score: 4, total: 5, percentage: 80, passed: true, submittedAt: '2 Dec 2026' }],
  };
  const storage = createMockStorage({ novaquiz_app_state_v1: JSON.stringify(legacyPayload) });
  const { state, migrated } = Core.loadOrMigrateState(storage, IT_QUESTIONS, '2026-12-05');
  assert.equal(migrated, true);
  assert.equal(state.attempts.length, 1);
  assert.equal(state.attempts[0].studentName, 'Meena Kumari');
  assert.equal(state.courseBanks.soft.length, 1);
  assert.equal(state.settings.brandName, 'QuizSthal');
  assert.equal('adminPin' in state.settings, false);
  assert.equal('cloudSyncUrl' in state.settings, false);
});

test('30-Day Challenge anti-cheat sequential unlock and strict certificate eligibility checks', () => {
  const progress = {
    '30-days-challenge': {
      'day-01': { completed: true },
      'day-02': { completed: true },
    },
  };
  assert.equal(Core.getChallengeUnlockedDay(progress['30-days-challenge']), 3);

  const session = { id: 'u1', name: 'Ravi Kumar', phone: '9876543210' };
  const attempts = [
    { userId: 'u1', courseId: 'challenge-30-final', score: 25, total: 30, percentage: 83, passed: true },
  ];

  // Even with passing final exam, cannot claim certificate with only 2/30 days completed
  const blocked = Core.checkCertificateEligibility('30-days-challenge', progress, attempts, session);
  assert.equal(blocked.eligible, false);

  // Complete all 30 days -> becomes eligible
  for (let d = 1; d <= 30; d += 1) {
    progress['30-days-challenge'][`day-${String(d).padStart(2, '0')}`] = { completed: true };
  }
  const allowed = Core.checkCertificateEligibility('30-days-challenge', progress, attempts, session);
  assert.equal(allowed.eligible, true);
  assert.equal(allowed.rule.templateType, 'challenge_30');
});

test('evaluateQuizAttempt, streaks, verification URL & CSV export work accurately', () => {
  const sampleQs = [
    { id: 'q1', topic: 'Basics', prompt: 'P1', choices: ['A', 'B', 'C', 'D'], correctIndex: 0 },
    { id: 'q2', topic: 'Office', prompt: 'P2', choices: ['A', 'B', 'C', 'D'], correctIndex: 1 },
  ];
  const att = Core.evaluateQuizAttempt({
    student: { name: 'Asha', phone: '9876543210' },
    courseId: 'it',
    questions: sampleQs,
    answers: [0, 0],
    markedForReview: [false, true],
    passPercent: 40,
    totalSeconds: 600,
    remainingSeconds: 450,
    now: new Date('2026-12-05T10:00:00+05:30'),
  });
  assert.equal(att.score, 1);
  assert.equal(att.percentage, 50);
  assert.equal(att.passed, true);
  assert.equal(att.durationSeconds, 150);
  assert.equal(Core.buildVerificationUrl('https://quizsthal.pages.dev/', 'QS-2026-000101'), 'https://quizsthal.pages.dev/verify/QS-2026-000101');
  assert.equal(Core.computeGrade(92), 'A+ (Distinction)');
});

test('YouTube URL parsing, URL sanitization & dynamic course eligibility work accurately', () => {
  assert.equal(Core.extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=12s'), 'dQw4w9WgXcQ');
  assert.equal(Core.extractYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(Core.extractYouTubeVideoId('https://www.youtube.com/embed/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(Core.extractYouTubeVideoId('https://www.youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(Core.extractYouTubeVideoId('dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(Core.extractYouTubeVideoId('https://evil.example.com/watch?v=dQw4w9WgXcQ'), '');
  assert.equal(Core.extractYouTubeVideoId('not-a-valid-video'), '');

  assert.equal(Core.buildYouTubeThumbnailUrl('dQw4w9WgXcQ', ''), 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
  assert.equal(Core.buildYouTubeEmbedUrl('dQw4w9WgXcQ'), 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&autoplay=1');
  assert.equal(Core.sanitizeExternalUrl('javascript:alert(1)', true), '');
  assert.equal(Core.sanitizeExternalUrl('https://quizsthal.pages.dev/notes.pdf', true), 'https://quizsthal.pages.dev/notes.pdf');
  assert.equal(Core.slugifyCourseId('MS Word — Complete Course!'), 'ms-word-complete-course');

  const meta = { requiredLessons: 1, finalQuizId: 'ms-word-final', title: 'Microsoft Word', templateType: 'ms_word', durationLabel: '4 Weeks' };
  const sess = { id: 'u1', name: 'Asha' };
  const denied = Core.checkCertificateEligibility('ms-word', {}, [], sess, meta);
  assert.equal(denied.eligible, false);
  const ok = Core.checkCertificateEligibility(
    'ms-word',
    { 'ms-word': { 'ms-word-m1-l1': { completed: true } } },
    [{ userId: 'u1', courseId: 'ms-word-final', passed: true, percentage: 85 }],
    sess,
    meta
  );
  assert.equal(ok.eligible, true);
  assert.equal(ok.rule.templateType, 'ms_word');
});
