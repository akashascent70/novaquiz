(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.QuizSthalCore = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const LEGACY_KEYS = ['rmbjs_quiz_github_v3', 'novaquiz_app_state_v1'];
  const STORAGE_KEY = 'quizsthal_app_state_v1';

  const COURSE_LABELS = {
    it: 'IT Skills Quiz',
    soft: 'Soft Skills Quiz',
    tailoring: 'Tailoring Quiz',
    'mock-fundamentals': 'Computer Fundamentals Mock Test',
    'cb-final': 'Computer Basics Final Assessment',
    'challenge-30-final': '30 Days Challenge Final Assessment',
    'ms-office-final': 'Complete MS Office Final Assessment',
  };

  const DEFAULT_QUIZZES = [
    {
      id: 'it',
      title: 'IT Skills & Computer Knowledge Quiz',
      titleHi: 'आईटी स्किल्स और कंप्यूटर ज्ञान क्विज़',
      category: 'IT Skills',
      description: 'Bilingual English & Hindi assessment covering Computer Fundamentals, Shortcuts, MS Office, Hardware/Software, and Internet.',
      durationMinutes: 30,
      passPercent: 40,
      questionLimit: 0,
      isPublished: true,
      isPractice: false,
      linkedCourseId: 'other-it',
      dataFile: 'assets/data/quizzes/it.json',
    },
    {
      id: 'soft',
      title: 'Soft Skills & Workplace Readiness Quiz',
      titleHi: 'सॉफ्ट स्किल्स और कम्युनिकेशन क्विज़',
      category: 'Soft Skills',
      description: '100 bilingual questions covering communication, teamwork, etiquette, time management, and interviews.',
      durationMinutes: 30,
      passPercent: 40,
      questionLimit: 0,
      isPublished: true,
      isPractice: false,
      linkedCourseId: 'other-soft',
      dataFile: 'assets/data/quizzes/soft.json',
    },
    {
      id: 'tailoring',
      title: 'Tailoring & Garment Craft Quiz',
      titleHi: 'टेलरिंग और सिलाई कौशल क्विज़',
      category: 'Tailoring',
      description: '100 bilingual vocational questions covering measurements, sewing machine basics, stitching, fabric patterns, and safety.',
      durationMinutes: 30,
      passPercent: 40,
      questionLimit: 0,
      isPublished: true,
      isPractice: false,
      linkedCourseId: 'other-tailoring',
      dataFile: 'assets/data/quizzes/tailoring.json',
    },
    {
      id: 'mock-fundamentals',
      title: 'Computer Fundamentals Quick Mock Test',
      titleHi: 'कंप्यूटर बेसिक्स मॉक टेस्ट',
      category: 'Mock Test',
      description: '20-question timed practice test covering essential hardware, OS, file management, shortcuts, and internet safety.',
      durationMinutes: 15,
      passPercent: 50,
      questionLimit: 20,
      isPublished: true,
      isPractice: true,
      linkedCourseId: 'computer-basics',
      dataFile: 'assets/data/quizzes/mock-fundamentals.json',
    },
    {
      id: 'cb-final',
      title: 'Computer Basics: Zero to Hero — Final Assessment',
      titleHi: 'कंप्यूटर बेसिक्स फाइनल परीक्षा',
      category: 'Course Final',
      description: '25-question final certification assessment for Computer Basics: Zero to Hero (7 Modules).',
      durationMinutes: 25,
      passPercent: 60,
      questionLimit: 25,
      isPublished: true,
      isPractice: false,
      linkedCourseId: 'computer-basics',
      dataFile: 'assets/data/quizzes/cb-final.json',
    },
    {
      id: 'challenge-30-final',
      title: '30 Days Computer Challenge — Day 30 Final Exam',
      titleHi: '30 दिन कंप्यूटर चैलेंज — फाइनल टेस्ट',
      category: 'Course Final',
      description: '30-question Day 30 Final Assessment covering Fundamentals, Windows, Internet, and MS Office basics.',
      durationMinutes: 30,
      passPercent: 60,
      questionLimit: 30,
      isPublished: true,
      isPractice: false,
      linkedCourseId: '30-days-challenge',
      dataFile: 'assets/data/quizzes/challenge-30-final.json',
    },
    {
      id: 'ms-office-final',
      title: 'Complete MS Office Course — Final Assessment',
      titleHi: 'MS Office (Word, Excel, PowerPoint) फाइनल परीक्षा',
      category: 'Course Final',
      description: '30-question practical certification exam across MS Word, MS Excel formulas/PivotTables, and PowerPoint.',
      durationMinutes: 30,
      passPercent: 60,
      questionLimit: 30,
      isPublished: true,
      isPractice: false,
      linkedCourseId: 'ms-office',
      dataFile: 'assets/data/quizzes/ms-office-final.json',
    },
  ];

  const DEFAULT_SETTINGS = {
    brandName: 'QuizSthal',
    tagline: 'Learn. Practice. Achieve.',
    centerName: 'QuizSthal',
    subtitle: 'Free lightweight educational platform with structured learning roadmaps, student quizzes, 30-day computer challenge, MS Office course, and verifiable PDF certificates.',
    siteUrl: 'https://quizsthal.pages.dev',
    timerMinutes: 30,
    passPercent: 40,
    questionsPerQuiz: 0,
    shuffleQuestions: true,
    autoResetNextDay: false,
    supabaseUrl: '',
    supabaseAnonKey: '',
  };

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function getEffectiveQuestionCount(settings, availableCount) {
    const avail = Math.max(0, Number(availableCount || 0));
    if (avail === 0) return 0;
    const limit = settings && settings.questionsPerQuiz !== undefined ? Number(settings.questionsPerQuiz) : 0;
    if (!Number.isFinite(limit) || limit <= 0) return avail;
    return Math.min(avail, Math.round(limit));
  }

  function getLocalDateStr(dateInput) {
    const d = dateInput instanceof Date ? dateInput : (dateInput ? new Date(dateInput) : new Date());
    if (Number.isNaN(d.getTime())) return getLocalDateStr(new Date());
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function addDaysToDateStr(dateStr, deltaDays) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ''));
    if (!match) return getLocalDateStr(new Date());
    const utc = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + Number(deltaDays || 0));
    const d = new Date(utc);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  }

  function normalizePhone(phone) {
    const digits = String(phone || '').replace(/\D/g, '');
    return /^[0-9]{10}$/.test(digits) ? digits : '';
  }

  function normalizeEmail(email) {
    const clean = String(email || '').trim().toLowerCase();
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean) ? clean : '';
  }

  function normalizeCourseId(course) {
    const raw = String(course || '').trim().toLowerCase();
    if (!raw) return 'it';
    if (raw === 'soft' || raw === 'soft-skills') return 'soft';
    if (raw === 'tailoring' || raw === 'sample-tailoring') return 'tailoring';
    if (COURSE_LABELS[raw] || /^[a-z0-9_-]{1,64}$/.test(raw)) return raw;
    return 'it';
  }

  function normalizeQuestion(item, fallbackId) {
    if (!item || typeof item !== 'object') return null;
    const prompt = String(item.prompt ?? item.question ?? '').trim();
    const rawChoices = Array.isArray(item.choices) ? item.choices : (Array.isArray(item.options) ? item.options : null);
    const rawIdx = item.correctIndex ?? item.correctChoiceIndex ?? item.correctAnswer ?? item.correct ?? item.answerIndex ?? item.answer;
    const correctIndex = Number(rawIdx);
    if (!prompt || !rawChoices || rawChoices.length !== 4) return null;
    const choices = rawChoices.map((c) => String(c ?? '').trim());
    if (choices.some((c) => c.length === 0)) return null;
    const safeIdx = Number.isInteger(correctIndex) && correctIndex >= 0 && correctIndex <= 3 ? correctIndex : -1;
    if (safeIdx === -1 && item.correctIndex !== undefined) return null;
    return {
      id: String(item.id || fallbackId || `q_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`),
      topic: String(item.topic || 'General').trim() || 'General',
      prompt,
      choices,
      correctIndex: safeIdx,
    };
  }

  function validateAndParseQuestionsImport(input) {
    let parsed = input;
    if (typeof input === 'string') {
      try {
        parsed = JSON.parse(input.replace(/^\uFEFF/, ''));
      } catch {
        return { ok: false, questions: [], totalCount: 0, validCount: 0, invalidCount: 0, errors: ['File is not valid JSON.'] };
      }
    }

    if (parsed && !Array.isArray(parsed) && typeof parsed === 'object') {
      if (Array.isArray(parsed.questions)) parsed = parsed.questions;
      else if (Array.isArray(parsed.items)) parsed = parsed.items;
      else if (Array.isArray(parsed.data)) parsed = parsed.data;
    }

    if (!Array.isArray(parsed)) {
      return { ok: false, questions: [], totalCount: 0, validCount: 0, invalidCount: 0, errors: ['JSON root must be an array of question objects.'] };
    }

    const questions = [];
    const errors = [];
    const stamp = Date.now();

    parsed.forEach((item, index) => {
      const rowNum = index + 1;
      if (!item || typeof item !== 'object') {
        errors.push(`Item #${rowNum}: Expected an object.`);
        return;
      }
      const prompt = String(item.prompt ?? item.question ?? '').trim();
      const rawChoices = Array.isArray(item.choices) ? item.choices : (Array.isArray(item.options) ? item.options : null);
      const rawIdx = item.correctIndex ?? item.correctChoiceIndex ?? item.correctAnswer ?? item.correct ?? item.answerIndex ?? item.answer;
      const correctIndex = Number(rawIdx);

      if (!prompt) {
        errors.push(`Item #${rowNum}: Missing "prompt" text.`);
        return;
      }
      if (!rawChoices || rawChoices.length !== 4 || rawChoices.some((c) => !String(c ?? '').trim())) {
        errors.push(`Item #${rowNum}: "choices" must contain exactly 4 non-empty strings.`);
        return;
      }
      if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3) {
        errors.push(`Item #${rowNum}: "correctIndex" must be 0, 1, 2, or 3.`);
        return;
      }

      questions.push({
        id: String(item.id || `imp_${stamp}_${index}`),
        topic: String(item.topic || 'Computer Basics').trim() || 'Computer Basics',
        prompt,
        choices: rawChoices.map((c) => String(c).trim()),
        correctIndex,
      });
    });

    return {
      ok: questions.length > 0,
      strictOk: questions.length > 0 && errors.length === 0,
      questions,
      totalCount: parsed.length,
      validCount: questions.length,
      invalidCount: errors.length,
      errors,
    };
  }

  function sanitizeCourseBank(list) {
    if (!Array.isArray(list)) return [];
    const out = [];
    list.forEach((q, idx) => {
      const normalized = normalizeQuestion(q, `q_${idx + 1}`);
      if (normalized && normalized.correctIndex >= 0) out.push(normalized);
    });
    return out;
  }

  function getAttemptDateStr(attempt) {
    if (!attempt || typeof attempt !== 'object') return '';
    if (typeof attempt.submittedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(attempt.submittedDate)) {
      return attempt.submittedDate;
    }
    const iso = attempt.submittedIso || attempt.submitted_at || attempt.submittedAt;
    if (iso) {
      const d = new Date(iso);
      if (!Number.isNaN(d.getTime())) return getLocalDateStr(d);
    }
    return '';
  }

  function buildTopicBreakdown(answerRecords) {
    if (!Array.isArray(answerRecords) || answerRecords.length === 0) return [];
    const map = new Map();
    answerRecords.forEach((item) => {
      const topic = String(item.topic || 'General').trim() || 'General';
      if (!map.has(topic)) map.set(topic, { topic, correct: 0, total: 0, percentage: 0 });
      const entry = map.get(topic);
      entry.total += 1;
      if (item.selected === item.correctIndex) entry.correct += 1;
    });
    return Array.from(map.values()).map((entry) => ({
      ...entry,
      percentage: entry.total > 0 ? Math.round((entry.correct / entry.total) * 100) : 0,
    }));
  }

  function normalizeAttempt(raw, fallbackIdx) {
    if (!raw || typeof raw !== 'object') return null;
    const courseId = normalizeCourseId(raw.quiz_id || raw.quizId || raw.courseId || raw.course_id || raw.course);
    const answers = Array.isArray(raw.answers || raw.answer_review) ? (raw.answers || raw.answer_review) : [];
    const total = Math.max(1, Number(raw.total || answers.length || 1));
    const score = Math.max(0, Math.min(total, Number(raw.score || 0)));
    const percentage = Number.isFinite(Number(raw.percentage))
      ? Math.max(0, Math.min(100, Math.round(Number(raw.percentage))))
      : Math.round((score / total) * 100);
    const rawTime = raw.submittedIso || raw.submitted_at || raw.submittedAt;
    const submittedIso = rawTime && !Number.isNaN(Date.parse(rawTime)) ? new Date(rawTime).toISOString() : new Date().toISOString();
    const submittedDate = getAttemptDateStr({ ...raw, submittedIso }) || getLocalDateStr(new Date(submittedIso));
    const submittedAt = raw.submittedAt && !raw.submitted_at
      ? String(raw.submittedAt)
      : new Date(submittedIso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

    return {
      id: String(raw.id || `QS-ATT-${Date.now()}_${fallbackIdx || 0}`),
      userId: raw.user_id || raw.userId || null,
      quizId: courseId,
      studentName: String(raw.studentName || raw.student_name || 'Student').trim() || 'Student',
      phone: String(raw.phone || raw.mobile_number || '').trim(),
      courseId,
      course: COURSE_LABELS[courseId] || String(raw.course || courseId),
      score,
      total,
      percentage,
      passed: Boolean(raw.passed),
      durationSeconds: Math.max(0, Math.round(Number(raw.durationSeconds ?? raw.duration_seconds ?? 0))),
      serverVerified: Boolean(raw.server_verified ?? raw.serverVerified),
      submittedAt,
      submittedDate,
      submittedIso,
      answers,
      topicBreakdown: Array.isArray(raw.topicBreakdown) ? raw.topicBreakdown : buildTopicBreakdown(answers),
      syncedToCloud: Boolean(raw.syncedToCloud || raw.server_verified),
    };
  }

  function sanitizeSettings(rawSettings) {
    const src = rawSettings && typeof rawSettings === 'object' ? rawSettings : {};
    const rawLimit = src.questionsPerQuiz === undefined || src.questionsPerQuiz === null || src.questionsPerQuiz === ''
      ? DEFAULT_SETTINGS.questionsPerQuiz
      : Number(src.questionsPerQuiz);
    const questionsPerQuiz = Number.isFinite(rawLimit) && rawLimit >= 0
      ? Math.min(1000, Math.round(rawLimit))
      : DEFAULT_SETTINGS.questionsPerQuiz;

    const rawCenter = String(src.centerName || '').trim();
    const cleanCenter = !rawCenter || /rmbjs|novaquiz/i.test(rawCenter) ? DEFAULT_SETTINGS.centerName : rawCenter;
    const rawSub = String(src.subtitle || '').trim();
    const cleanSub = !rawSub || /novaquiz|rmbjs/i.test(rawSub) ? DEFAULT_SETTINGS.subtitle : rawSub;

    return {
      brandName: 'QuizSthal',
      tagline: 'Learn. Practice. Achieve.',
      centerName: cleanCenter,
      subtitle: cleanSub,
      siteUrl: String(src.siteUrl || DEFAULT_SETTINGS.siteUrl).trim().replace(/\/+$/, ''),
      timerMinutes: Math.max(1, Math.min(180, Number(src.timerMinutes) || DEFAULT_SETTINGS.timerMinutes)),
      passPercent: Math.max(1, Math.min(100, Number(src.passPercent) || DEFAULT_SETTINGS.passPercent)),
      questionsPerQuiz,
      shuffleQuestions: src.shuffleQuestions !== undefined ? Boolean(src.shuffleQuestions) : DEFAULT_SETTINGS.shuffleQuestions,
      autoResetNextDay: src.autoResetNextDay !== undefined ? Boolean(src.autoResetNextDay) : DEFAULT_SETTINGS.autoResetNextDay,
      supabaseUrl: String(src.supabaseUrl || '').trim().replace(/\/+$/, ''),
      supabaseAnonKey: String(src.supabaseAnonKey || '').trim(),
    };
  }

  function createInitialState(defaultItQuestions, todayStr) {
    const itBank = Array.isArray(defaultItQuestions) ? clone(defaultItQuestions) : [];
    const today = todayStr || getLocalDateStr();
    return {
      schemaVersion: 3,
      migratedFrom: null,
      settings: clone(DEFAULT_SETTINGS),
      selectedCourse: 'it',
      activeDate: today,
      courseBanks: { it: itBank, soft: [], tailoring: [] },
      bankUpdatedAt: { it: '', soft: '', tailoring: '' },
      settingsUpdatedAt: '',
      questions: clone(itBank),
      quizzes: clone(DEFAULT_QUIZZES),
      coursesMeta: [],
      students: [],
      attempts: [],
      enrollments: {},
      lessonProgress: {},
      certificates: [],
      studentSession: null,
      activeQuiz: null,
      lastLearningTarget: null,
    };
  }

  function normalizeStudentSession(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const name = String(raw.fullName || raw.full_name || raw.name || '').trim();
    const phone = normalizePhone(raw.phone || raw.mobile_number || raw.mobileNumber);
    const email = normalizeEmail(raw.email);
    if (!name && !email) return null;
    return {
      id: raw.id || null,
      name: name || 'Student',
      fullName: name || 'Student',
      email: email || '',
      phone: phone || '',
      mobileNumber: phone || '',
      role: raw.role === 'admin' ? 'admin' : 'student',
      accountStatus: raw.accountStatus || raw.account_status || 'active',
      accessToken: raw.accessToken || raw.access_token || '',
      refreshToken: raw.refreshToken || raw.refresh_token || '',
      expiresAt: Number(raw.expiresAt || raw.expires_at || 0),
      loggedInAt: raw.loggedInAt || new Date().toISOString(),
    };
  }

  function restoreActiveQuizState(raw) {
    if (!raw || typeof raw !== 'object') return null;
    if (!raw.student || !raw.student.name) return null;
    if (!Array.isArray(raw.questions) || raw.questions.length === 0) return null;

    const total = raw.questions.length;
    const answers = new Array(total).fill(null);
    if (Array.isArray(raw.answers)) {
      for (let i = 0; i < total; i += 1) {
        const val = raw.answers[i];
        if (val !== null && val !== undefined && Number.isInteger(Number(val)) && Number(val) >= 0 && Number(val) <= 3) {
          answers[i] = Number(val);
        }
      }
    }
    const markedForReview = new Array(total).fill(false);
    if (Array.isArray(raw.markedForReview)) {
      for (let i = 0; i < total; i += 1) {
        markedForReview[i] = Boolean(raw.markedForReview[i]);
      }
    }
    const remainingSeconds = Math.max(0, Math.round(Number(raw.remainingSeconds ?? 0)));
    if (remainingSeconds <= 0) return null;

    return {
      version: 2,
      student: {
        id: raw.student.id || null,
        name: String(raw.student.name).trim(),
        email: String(raw.student.email || '').trim(),
        phone: normalizePhone(raw.student.phone || raw.student.mobileNumber) || '',
      },
      course: normalizeCourseId(raw.course),
      quizTitle: String(raw.quizTitle || COURSE_LABELS[normalizeCourseId(raw.course)] || 'Student Quiz'),
      passPercent: Number(raw.passPercent || 40),
      questions: clone(raw.questions),
      questionOrder: Array.isArray(raw.questionOrder) ? [...raw.questionOrder] : raw.questions.map((q) => q.id),
      answers,
      markedForReview,
      currentIndex: Math.max(0, Math.min(total - 1, Math.round(Number(raw.currentIndex ?? 0)))),
      totalSeconds: Math.max(remainingSeconds, Math.round(Number(raw.totalSeconds ?? remainingSeconds))),
      remainingSeconds,
      startedAt: Number(raw.startedAt || Date.now()),
      lastSavedTimestamp: Number(raw.lastSavedTimestamp || Date.now()),
    };
  }

  function migrateLegacyState(legacyRaw, legacyKeyName, defaultItQuestions, todayStr) {
    let parsed = legacyRaw;
    if (typeof legacyRaw === 'string') {
      try { parsed = JSON.parse(legacyRaw); } catch { parsed = null; }
    }
    const base = createInitialState(defaultItQuestions, todayStr);
    if (!parsed || typeof parsed !== 'object') return base;

    const legacySettings = parsed.settings && typeof parsed.settings === 'object' ? { ...parsed.settings } : {};
    delete legacySettings.adminPin;
    delete legacySettings.cloudSyncUrl;

    const mergedSettings = sanitizeSettings({
      ...DEFAULT_SETTINGS,
      ...legacySettings,
      questionsPerQuiz: Number(legacySettings.questionsPerQuiz) === 50 ? 0 : legacySettings.questionsPerQuiz,
      autoResetNextDay: false,
    });

    const rawBanks = parsed.courseBanks && typeof parsed.courseBanks === 'object' ? parsed.courseBanks : {};
    const fallbackIt = Array.isArray(parsed.questions) && parsed.questions.length > 0
      ? sanitizeCourseBank(parsed.questions)
      : clone(defaultItQuestions || []);

    const courseBanks = {
      it: Array.isArray(rawBanks.it) ? sanitizeCourseBank(rawBanks.it) : fallbackIt,
      soft: Array.isArray(rawBanks.soft) ? sanitizeCourseBank(rawBanks.soft) : [],
      tailoring: Array.isArray(rawBanks.tailoring) ? sanitizeCourseBank(rawBanks.tailoring) : [],
    };
    const selectedCourse = normalizeCourseId(parsed.selectedCourse);
    const attempts = Array.isArray(parsed.attempts)
      ? parsed.attempts.map((a, idx) => normalizeAttempt(a, idx)).filter(Boolean)
      : [];

    return {
      ...base,
      schemaVersion: 3,
      migratedFrom: legacyKeyName,
      settings: mergedSettings,
      selectedCourse,
      activeDate: String(parsed.activeDate || todayStr || getLocalDateStr()),
      courseBanks,
      questions: courseBanks[selectedCourse] || [],
      attempts,
    };
  }

  function normalizeState(rawState, defaultItQuestions, todayStr) {
    const fallback = createInitialState(defaultItQuestions, todayStr);
    if (!rawState || typeof rawState !== 'object') return fallback;

    const rawBanks = rawState.courseBanks && typeof rawState.courseBanks === 'object' ? rawState.courseBanks : {};
    const courseBanks = { ...rawBanks };
    if (!Array.isArray(courseBanks.it)) courseBanks.it = clone(defaultItQuestions || []);
    else courseBanks.it = sanitizeCourseBank(courseBanks.it);
    if (!Array.isArray(courseBanks.soft)) courseBanks.soft = [];
    else courseBanks.soft = sanitizeCourseBank(courseBanks.soft);
    if (!Array.isArray(courseBanks.tailoring)) courseBanks.tailoring = [];
    else courseBanks.tailoring = sanitizeCourseBank(courseBanks.tailoring);

    Object.keys(courseBanks).forEach((k) => {
      if (!['it', 'soft', 'tailoring'].includes(k)) {
        courseBanks[k] = sanitizeCourseBank(courseBanks[k]);
      }
    });

    const selectedCourse = normalizeCourseId(rawState.selectedCourse);
    const quizzesMap = new Map();
    DEFAULT_QUIZZES.forEach((q) => quizzesMap.set(q.id, clone(q)));
    if (Array.isArray(rawState.quizzes)) {
      rawState.quizzes.forEach((q) => {
        if (q && q.id) quizzesMap.set(q.id, { ...(quizzesMap.get(q.id) || {}), ...q });
      });
    }

    return {
      ...fallback,
      schemaVersion: 3,
      migratedFrom: rawState.migratedFrom || null,
      settings: sanitizeSettings(rawState.settings),
      selectedCourse,
      activeDate: String(rawState.activeDate || todayStr || getLocalDateStr()),
      courseBanks,
      bankUpdatedAt: rawState.bankUpdatedAt && typeof rawState.bankUpdatedAt === 'object' ? rawState.bankUpdatedAt : { it: '', soft: '', tailoring: '' },
      settingsUpdatedAt: String(rawState.settingsUpdatedAt || ''),
      questions: courseBanks[selectedCourse] || [],
      quizzes: Array.from(quizzesMap.values()),
      coursesMeta: Array.isArray(rawState.coursesMeta) ? rawState.coursesMeta : [],
      students: Array.isArray(rawState.students) ? rawState.students : [],
      attempts: Array.isArray(rawState.attempts) ? rawState.attempts.map((a, idx) => normalizeAttempt(a, idx)).filter(Boolean) : [],
      enrollments: rawState.enrollments && typeof rawState.enrollments === 'object' ? rawState.enrollments : {},
      lessonProgress: rawState.lessonProgress && typeof rawState.lessonProgress === 'object' ? rawState.lessonProgress : {},
      certificates: Array.isArray(rawState.certificates) ? rawState.certificates : [],
      studentSession: normalizeStudentSession(rawState.studentSession),
      activeQuiz: restoreActiveQuizState(rawState.activeQuiz),
      lastLearningTarget: rawState.lastLearningTarget || null,
    };
  }

  function applyNextDayAutoReset(state, todayStr) {
    const today = todayStr || getLocalDateStr();
    if (!state || typeof state !== 'object') return { state, didReset: false };
    const shouldReset = Boolean(state.settings && state.settings.autoResetNextDay) && Boolean(state.activeDate) && state.activeDate !== today;
    if (!shouldReset) {
      if (!state.activeDate) state.activeDate = today;
      return { state, didReset: false };
    }
    return {
      state: {
        ...state,
        activeDate: today,
        courseBanks: { ...state.courseBanks, it: [], soft: [], tailoring: [] },
        bankUpdatedAt: { ...state.bankUpdatedAt, it: '', soft: '', tailoring: '' },
        questions: [],
        activeQuiz: null,
      },
      didReset: true,
    };
  }

  function loadOrMigrateState(storage, defaultItQuestions, todayStr) {
    const today = todayStr || getLocalDateStr();
    let state = null;
    let migrated = false;

    try {
      const currentRaw = storage && storage.getItem(STORAGE_KEY);
      if (currentRaw) {
        state = normalizeState(JSON.parse(currentRaw), defaultItQuestions, today);
      } else {
        for (const key of LEGACY_KEYS.slice().reverse()) {
          const legacyRaw = storage && storage.getItem(key);
          if (legacyRaw) {
            state = migrateLegacyState(legacyRaw, key, defaultItQuestions, today);
            migrated = true;
            break;
          }
        }
        if (!state) state = createInitialState(defaultItQuestions, today);
      }
    } catch {
      state = createInitialState(defaultItQuestions, today);
    }

    const resetResult = applyNextDayAutoReset(state, today);
    state = resetResult.state;

    if (storage && (migrated || resetResult.didReset || !storage.getItem(STORAGE_KEY))) {
      try { storage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
    }

    return { state, migrated, didReset: resetResult.didReset };
  }

  function applyCloudSyncPayload(state, cloudPayload) {
    if (!state || typeof state !== 'object' || !cloudPayload || typeof cloudPayload !== 'object') {
      return { state, changed: false };
    }
    const nextCourseBanks = { ...state.courseBanks };
    const nextBankUpdatedAt = { ...state.bankUpdatedAt };
    let changed = false;
    let nextActiveDate = state.activeDate;
    const remoteBanks = cloudPayload.banksByCourse && typeof cloudPayload.banksByCourse === 'object' ? cloudPayload.banksByCourse : {};

    Object.keys(remoteBanks).forEach((cid) => {
      const remote = remoteBanks[cid];
      if (!remote || !Array.isArray(remote.questions)) return;
      const remoteTs = Date.parse(remote.updatedAt || '') || 0;
      const localTs = Date.parse(nextBankUpdatedAt[cid] || '') || 0;
      if (!localTs || remoteTs >= localTs) {
        nextCourseBanks[cid] = sanitizeCourseBank(remote.questions);
        if (remote.updatedAt) nextBankUpdatedAt[cid] = String(remote.updatedAt);
        if (remote.activeDate) nextActiveDate = String(remote.activeDate);
        changed = true;
      }
    });

    let nextSettings = state.settings;
    let nextSettingsUpdatedAt = String(state.settingsUpdatedAt || '');
    const remoteSet = cloudPayload.portalSettings && typeof cloudPayload.portalSettings === 'object' ? cloudPayload.portalSettings : null;
    if (remoteSet && remoteSet.settings && typeof remoteSet.settings === 'object') {
      const remoteSetTs = Date.parse(remoteSet.updatedAt || '') || 0;
      const localSetTs = Date.parse(nextSettingsUpdatedAt || '') || 0;
      if (!localSetTs || remoteSetTs >= localSetTs) {
        const src = remoteSet.settings;
        nextSettings = sanitizeSettings({
          ...state.settings,
          ...src,
          supabaseUrl: state.settings.supabaseUrl,
          supabaseAnonKey: state.settings.supabaseAnonKey,
        });
        if (remoteSet.updatedAt) nextSettingsUpdatedAt = String(remoteSet.updatedAt);
        changed = true;
      }
    }

    if (!changed) return { state, changed: false };
    const selectedCourse = normalizeCourseId(state.selectedCourse);
    return {
      state: {
        ...state,
        settings: nextSettings,
        activeDate: nextActiveDate,
        courseBanks: nextCourseBanks,
        bankUpdatedAt: nextBankUpdatedAt,
        settingsUpdatedAt: nextSettingsUpdatedAt,
        questions: nextCourseBanks[selectedCourse] || [],
      },
      changed: true,
    };
  }

  function shuffleArray(items, randomFn) {
    const arr = [...items];
    const rng = typeof randomFn === 'function' ? randomFn : Math.random;
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function createActiveQuizState({ student, courseId, quizTitle, questionPool, settings, randomFn, now }) {
    const pool = Array.isArray(questionPool) ? questionPool : [];
    const safeCourse = normalizeCourseId(courseId);
    const limit = getEffectiveQuestionCount(settings, pool.length);
    const ordered = settings && settings.shuffleQuestions ? shuffleArray(pool, randomFn) : [...pool];
    const selectedQuestions = ordered.slice(0, limit);
    const totalSeconds = Math.max(60, Math.round((Number(settings && settings.timerMinutes) || 30) * 60));
    const ts = typeof now === 'number' ? now : Date.now();

    return {
      version: 2,
      student: {
        id: student.id || null,
        name: String(student.name || student.fullName || '').trim(),
        email: String(student.email || '').trim(),
        phone: normalizePhone(student.phone || student.mobileNumber) || '',
      },
      course: safeCourse,
      quizTitle: String(quizTitle || COURSE_LABELS[safeCourse] || safeCourse),
      passPercent: Number((settings && settings.passPercent) || 40),
      questions: clone(selectedQuestions),
      questionOrder: selectedQuestions.map((q) => q.id),
      answers: new Array(selectedQuestions.length).fill(null),
      markedForReview: new Array(selectedQuestions.length).fill(false),
      currentIndex: 0,
      totalSeconds,
      remainingSeconds: totalSeconds,
      startedAt: ts,
      lastSavedTimestamp: ts,
    };
  }

  function tickActiveQuizTimer(activeQuiz, nowTs) {
    if (!activeQuiz) return { activeQuiz: null, expired: false };
    const nextRemaining = Math.max(0, Number(activeQuiz.remainingSeconds || 0) - 1);
    return {
      activeQuiz: { ...activeQuiz, remainingSeconds: nextRemaining, lastSavedTimestamp: typeof nowTs === 'number' ? nowTs : Date.now() },
      expired: nextRemaining <= 0,
    };
  }

  function evaluateQuizAttempt({ student, courseId, questions, answers, markedForReview, passPercent, totalSeconds, remainingSeconds, now }) {
    const safeCourse = normalizeCourseId(courseId);
    const qList = Array.isArray(questions) ? questions : [];
    const ansList = Array.isArray(answers) ? answers : [];
    const markList = Array.isArray(markedForReview) ? markedForReview : [];

    let score = 0;
    const answerRecords = qList.map((q, i) => {
      const selected = ansList[i] !== undefined && ansList[i] !== null ? Number(ansList[i]) : null;
      const hasLocalKey = Number.isInteger(q.correctIndex) && q.correctIndex >= 0;
      const isCorrect = hasLocalKey && selected === q.correctIndex;
      if (isCorrect) score += 1;
      return {
        id: q.id || `q_${i + 1}`,
        topic: q.topic || 'General',
        prompt: q.prompt,
        choices: [...q.choices],
        selected,
        correctIndex: hasLocalKey ? q.correctIndex : -1,
        marked: Boolean(markList[i]),
      };
    });

    const total = qList.length;
    const percentage = total > 0 ? Math.round((score / total) * 100) : 0;
    const threshold = Number.isFinite(Number(passPercent)) ? Number(passPercent) : 40;
    const passed = total > 0 && percentage >= threshold;
    const dur = Math.max(0, Math.round(Number(totalSeconds || 0) - Math.max(0, Number(remainingSeconds || 0))));
    const ts = now instanceof Date ? now : (now ? new Date(now) : new Date());
    const submittedIso = ts.toISOString();
    const submittedDate = getLocalDateStr(ts);
    const submittedAt = ts.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
    const id = `QS-${submittedDate.replace(/-/g, '')}-${String(ts.getTime()).slice(-5)}${Math.random().toString(36).slice(2, 5).toUpperCase()}`;

    return {
      id,
      userId: (student && student.id) || null,
      quizId: safeCourse,
      studentName: String(student && (student.name || student.fullName) ? (student.name || student.fullName) : 'Student').trim(),
      phone: normalizePhone(student && (student.phone || student.mobileNumber)) || '',
      courseId: safeCourse,
      course: COURSE_LABELS[safeCourse] || safeCourse,
      score,
      total,
      percentage,
      passed,
      durationSeconds: dur,
      serverVerified: false,
      submittedAt,
      submittedDate,
      submittedIso,
      answers: answerRecords,
      topicBreakdown: buildTopicBreakdown(answerRecords),
      syncedToCloud: false,
    };
  }

  function computeDailyStreak(attempts, todayStr) {
    const today = todayStr || getLocalDateStr();
    const datesSet = new Set();
    (attempts || []).forEach((a) => {
      const d = getAttemptDateStr(a);
      if (d) datesSet.add(d);
    });
    const sortedDates = Array.from(datesSet).sort();
    let longestStreak = 0;
    let run = 0;
    let prev = null;
    sortedDates.forEach((d) => {
      run = prev && addDaysToDateStr(prev, 1) === d ? run + 1 : 1;
      if (run > longestStreak) longestStreak = run;
      prev = d;
    });
    const hasCompletedToday = datesSet.has(today);
    const yesterday = addDaysToDateStr(today, -1);
    let anchor = hasCompletedToday ? today : (datesSet.has(yesterday) ? yesterday : null);
    let currentStreak = 0;
    while (anchor && datesSet.has(anchor)) {
      currentStreak += 1;
      anchor = addDaysToDateStr(anchor, -1);
    }
    return { currentStreak, longestStreak, hasCompletedToday, activeDates: sortedDates };
  }

  function computeStudentActivitySummary(allAttempts, phoneOrUserId, todayStr, calendarDays) {
    const today = todayStr || getLocalDateStr();
    const targetPhone = normalizePhone(phoneOrUserId);
    const targetId = String(phoneOrUserId || '').trim();
    const daysCount = Math.max(7, Number(calendarDays) || 14);

    const studentAttempts = (allAttempts || [])
      .filter((a) => {
        if (targetId && a.userId && a.userId === targetId) return true;
        if (targetPhone) return (normalizePhone(a.phone) || String(a.phone || '').trim()) === targetPhone;
        return false;
      })
      .sort((a, b) => (Date.parse(b.submittedIso || '') || 0) - (Date.parse(a.submittedIso || '') || 0));

    const todayAttempts = studentAttempts.filter((a) => getAttemptDateStr(a) === today);
    const totalQuizzes = studentAttempts.length;
    const byDateMap = new Map();
    studentAttempts.forEach((a) => {
      const d = getAttemptDateStr(a) || today;
      if (!byDateMap.has(d)) byDateMap.set(d, []);
      byDateMap.get(d).push(a);
    });

    const calendar = [];
    for (let i = daysCount - 1; i >= 0; i -= 1) {
      const date = addDaysToDateStr(today, -i);
      const list = byDateMap.get(date) || [];
      calendar.push({
        date,
        count: list.length,
        passedCount: list.filter((a) => a.passed).length,
        avgPercent: list.length > 0 ? Math.round(list.reduce((s, a) => s + Number(a.percentage || 0), 0) / list.length) : 0,
      });
    }

    return {
      phone: targetPhone,
      streak: computeDailyStreak(studentAttempts, today),
      todayStats: {
        date: today,
        quizzesCompleted: todayAttempts.length,
        questionsPracticed: todayAttempts.reduce((s, a) => s + Number(a.total || 0), 0),
        averageScorePercent: todayAttempts.length > 0 ? Math.round(todayAttempts.reduce((s, a) => s + Number(a.percentage || 0), 0) / todayAttempts.length) : 0,
        timeSpentSeconds: todayAttempts.reduce((s, a) => s + Number(a.durationSeconds || 0), 0),
      },
      overallStats: {
        quizzesCompleted: totalQuizzes,
        questionsPracticed: studentAttempts.reduce((s, a) => s + Number(a.total || 0), 0),
        averageScorePercent: totalQuizzes > 0 ? Math.round(studentAttempts.reduce((s, a) => s + Number(a.percentage || 0), 0) / totalQuizzes) : 0,
        bestScorePercent: totalQuizzes > 0 ? Math.max(...studentAttempts.map((a) => Number(a.percentage || 0))) : 0,
        timeSpentSeconds: studentAttempts.reduce((s, a) => s + Number(a.durationSeconds || 0), 0),
      },
      calendar,
      historyByDate: Array.from(byDateMap.entries()).sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([date, attempts]) => ({ date, attempts })),
      attempts: studentAttempts,
    };
  }

  function filterAdminAttempts(allAttempts, filters) {
    const opts = filters && typeof filters === 'object' ? filters : {};
    const today = opts.todayStr || getLocalDateStr();
    const dateFilter = opts.dateFilter || 'all';
    const customDate = String(opts.customDate || '').trim();
    const courseFilter = opts.courseFilter || 'All';
    const statusFilter = opts.statusFilter || 'All';
    const search = String(opts.searchQuery || '').trim().toLowerCase();
    const sevenDaysAgo = addDaysToDateStr(today, -6);

    return (allAttempts || []).filter((a) => {
      const d = getAttemptDateStr(a);
      if (dateFilter === 'today' && d !== today) return false;
      if (dateFilter === '7days' && (!d || d < sevenDaysAgo || d > today)) return false;
      if (dateFilter === 'custom' && customDate && d !== customDate) return false;
      if (courseFilter !== 'All' && normalizeCourseId(a.courseId || a.course) !== courseFilter) return false;
      if (statusFilter === 'Passed' && !a.passed) return false;
      if (statusFilter === 'Failed' && a.passed) return false;
      if (search) {
        const nameMatch = String(a.studentName || '').toLowerCase().includes(search);
        const phoneMatch = String(a.phone || '').toLowerCase().includes(search);
        if (!nameMatch && !phoneMatch) return false;
      }
      return true;
    });
  }

  function computeAdminAnalytics(filteredAttempts) {
    const list = Array.isArray(filteredAttempts) ? filteredAttempts : [];
    const totalAttempts = list.length;
    const uniqueStudents = new Set();
    list.forEach((a) => {
      const key = a.userId || normalizePhone(a.phone) || String(a.studentName || '').trim().toLowerCase();
      if (key) uniqueStudents.add(key);
    });
    return {
      activeStudents: uniqueStudents.size,
      totalAttempts,
      averageScorePercent: totalAttempts > 0 ? Math.round(list.reduce((s, a) => s + Number(a.percentage || 0), 0) / totalAttempts) : 0,
      passRatePercent: totalAttempts > 0 ? Math.round((list.filter((a) => a.passed).length / totalAttempts) * 100) : 0,
    };
  }

  function buildResultsCsv(attempts) {
    const headers = ['Attempt ID', 'Student Name', 'Mobile Number', 'Quiz', 'Score', 'Total', 'Percentage', 'Status', 'Duration (Seconds)', 'Submitted Date', 'Submitted At'];
    const esc = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
    const rows = (attempts || []).map((a) => [
      a.id || '', a.studentName || '', a.phone || '', a.course || a.courseId || '',
      a.score ?? 0, a.total ?? 0, `${a.percentage ?? 0}%`, a.passed ? 'PASS' : 'FAIL',
      a.durationSeconds ?? 0, getAttemptDateStr(a), a.submittedAt || '',
    ].map(esc).join(','));
    return [headers.join(','), ...rows].join('\n');
  }

  function formatDuration(seconds) {
    const sec = Math.max(0, Math.round(Number(seconds || 0)));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h > 0) return `${h}h ${m}m`;
    if (m > 0) return `${m}m ${s}s`;
    return `${s}s`;
  }

  function computeGrade(pct) {
    const n = Number(pct || 0);
    if (n >= 90) return 'A+ (Distinction)';
    if (n >= 75) return 'A (First Class)';
    if (n >= 60) return 'B (Merit)';
    return 'C (Pass)';
  }

  function getChallengeUnlockedDay(challengeProgressMap) {
    const map = challengeProgressMap && typeof challengeProgressMap === 'object' ? challengeProgressMap : {};
    for (let d = 1; d <= 30; d += 1) {
      const key = `day-${String(d).padStart(2, '0')}`;
      if (!map[key] || !map[key].completed) return d;
    }
    return 30;
  }

  function computeCourseProgress(courseId, totalLessons, lessonProgressState) {
    const map = (lessonProgressState && lessonProgressState[courseId]) || {};
    const total = Math.max(1, Number(totalLessons || 1));
    const completedIds = Object.keys(map).filter((k) => map[k] && map[k].completed);
    const completedCount = Math.min(total, completedIds.length);
    return {
      completedCount,
      totalCount: total,
      percentage: Math.round((completedCount / total) * 100),
      completedIds,
    };
  }

  function extractYouTubeVideoId(input) {
    const raw = String(input || '').trim();
    if (!raw) return '';
    if (/^[A-Za-z0-9_-]{11}$/.test(raw)) return raw;
    try {
      const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
      const u = new URL(normalized);
      const host = u.hostname.toLowerCase().replace(/^www\./, '');
      if (host === 'youtu.be') {
        const seg = u.pathname.split('/').filter(Boolean)[0] || '';
        return /^[A-Za-z0-9_-]{11}$/.test(seg) ? seg : '';
      }
      if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
        const vParam = u.searchParams.get('v');
        if (vParam && /^[A-Za-z0-9_-]{11}$/.test(vParam)) return vParam;
        const parts = u.pathname.split('/').filter(Boolean);
        if ((parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live') && parts[1] && /^[A-Za-z0-9_-]{11}$/.test(parts[1])) {
          return parts[1];
        }
      }
    } catch {}
    return '';
  }

  function sanitizeExternalUrl(url, allowRelativeAsset) {
    const raw = String(url || '').trim();
    if (!raw) return '';
    if (allowRelativeAsset && /^(?:\.\.?\/)?assets\/[A-Za-z0-9_./-]+$/i.test(raw)) {
      return raw;
    }
    try {
      const u = new URL(raw);
      if (u.protocol === 'https:' || u.protocol === 'http:') return u.href;
    } catch {}
    return '';
  }

  function buildYouTubeThumbnailUrl(videoId, customThumbnailUrl) {
    const custom = sanitizeExternalUrl(customThumbnailUrl, true);
    if (custom) return custom;
    const vid = extractYouTubeVideoId(videoId);
    return vid ? `https://i.ytimg.com/vi/${vid}/hqdefault.jpg` : '';
  }

  function buildYouTubeEmbedUrl(videoId) {
    const vid = extractYouTubeVideoId(videoId);
    return vid ? `https://www.youtube-nocookie.com/embed/${vid}?rel=0&autoplay=1` : '';
  }

  function slugifyCourseId(input) {
    return String(input || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48);
  }

  function checkCertificateEligibility(courseId, lessonProgressState, attempts, studentSession, courseMeta) {
    const cid = String(courseId || '').trim().toLowerCase();
    const rules = {
      '30-days-challenge': { requiredLessons: 30, quizId: 'challenge-30-final', title: '30 Days Computer Challenge', templateType: 'challenge_30', durationLabel: '30 Days Structured Track' },
      'computer-basics': { requiredLessons: 18, quizId: 'cb-final', title: 'Computer Basics: Zero to Hero', templateType: 'computer_basics', durationLabel: '7-Module Foundation Course' },
      'ms-office': { requiredLessons: 24, quizId: 'ms-office-final', title: 'Complete MS Office Course (Word, Excel & PowerPoint)', templateType: 'ms_office', durationLabel: 'Comprehensive Office Track' },
    };

    let rule = rules[cid] || null;
    if (courseMeta && typeof courseMeta === 'object') {
      const metaReq = Number(courseMeta.requiredLessons ?? (rule ? rule.requiredLessons : 0));
      const metaQuiz = String(courseMeta.finalQuizId || (rule ? rule.quizId : cid) || cid).trim().toLowerCase();
      rule = {
        requiredLessons: Number.isFinite(metaReq) && metaReq >= 0 ? metaReq : 0,
        quizId: metaQuiz,
        title: String(courseMeta.title || (rule ? rule.title : cid.toUpperCase())),
        templateType: String(courseMeta.templateType || (rule ? rule.templateType : 'course_assessment')),
        durationLabel: String(courseMeta.durationLabel || (rule ? rule.durationLabel : 'Self-Paced Track')),
      };
    }

    const studentAttempts = (attempts || []).filter((a) => {
      if (!studentSession) return false;
      if (studentSession.id && a.userId) return a.userId === studentSession.id;
      if (studentSession.phone && a.phone) return a.phone === studentSession.phone;
      return String(a.studentName || '').toLowerCase() === String(studentSession.name || '').toLowerCase();
    });

    if (rule) {
      const prog = computeCourseProgress(cid, Math.max(1, rule.requiredLessons), lessonProgressState);
      if (rule.requiredLessons > 0 && prog.completedCount < rule.requiredLessons) {
        return {
          eligible: false,
          reason: `Complete all ${rule.requiredLessons} required lessons/days first (${prog.completedCount}/${rule.requiredLessons} completed).`,
          completedLessons: prog.completedCount,
          requiredLessons: rule.requiredLessons,
        };
      }
      const bestPass = studentAttempts
        .filter((a) => (a.courseId === rule.quizId || a.quizId === rule.quizId) && a.passed)
        .sort((a, b) => b.percentage - a.percentage)[0];
      if (!bestPass) {
        return {
          eligible: false,
          reason: `Pass the final assessment (${rule.quizId}) to unlock your certificate.`,
          completedLessons: prog.completedCount,
          requiredLessons: rule.requiredLessons,
        };
      }
      return { eligible: true, rule, attempt: bestPass };
    }

    const bestQuizPass = studentAttempts
      .filter((a) => a.courseId === cid && a.passed)
      .sort((a, b) => b.percentage - a.percentage)[0];
    if (!bestQuizPass) {
      return { eligible: false, reason: 'Pass the quiz assessment to earn this certificate.' };
    }
    return {
      eligible: true,
      rule: {
        requiredLessons: 0,
        quizId: cid,
        title: COURSE_LABELS[cid] || cid.toUpperCase(),
        templateType: 'course_assessment',
        durationLabel: 'Skill Assessment',
      },
      attempt: bestQuizPass,
    };
  }

  function buildVerificationUrl(siteUrl, certNumber) {
    const base = String(siteUrl || DEFAULT_SETTINGS.siteUrl).trim().replace(/\/+$/, '');
    return `${base}/verify/${encodeURIComponent(String(certNumber || '').trim())}`;
  }

  return {
    LEGACY_KEYS,
    STORAGE_KEY,
    COURSE_LABELS,
    DEFAULT_QUIZZES,
    DEFAULT_SETTINGS,
    getEffectiveQuestionCount,
    getLocalDateStr,
    addDaysToDateStr,
    normalizePhone,
    normalizeEmail,
    normalizeCourseId,
    normalizeQuestion,
    validateAndParseQuestionsImport,
    sanitizeCourseBank,
    getAttemptDateStr,
    normalizeAttempt,
    sanitizeSettings,
    createInitialState,
    migrateLegacyState,
    normalizeState,
    applyNextDayAutoReset,
    loadOrMigrateState,
    applyCloudSyncPayload,
    shuffleArray,
    createActiveQuizState,
    restoreActiveQuizState,
    tickActiveQuizTimer,
    buildTopicBreakdown,
    evaluateQuizAttempt,
    computeDailyStreak,
    computeStudentActivitySummary,
    filterAdminAttempts,
    computeAdminAnalytics,
    buildResultsCsv,
    formatDuration,
    computeGrade,
    getChallengeUnlockedDay,
    computeCourseProgress,
    checkCertificateEligibility,
    buildVerificationUrl,
    extractYouTubeVideoId,
    sanitizeExternalUrl,
    buildYouTubeThumbnailUrl,
    buildYouTubeEmbedUrl,
    slugifyCourseId,
  };
}));
