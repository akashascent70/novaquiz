(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.NovaQuizCore = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const LEGACY_STORAGE_KEY = 'rmbjs_quiz_github_v3';
  const STORAGE_KEY = 'novaquiz_app_state_v1';

  const COURSE_LABELS = {
    it: 'IT Skills',
    soft: 'Soft Skills',
    tailoring: 'Sample Tailoring',
  };

  const COURSE_FULL_LABELS = {
    it: 'IT Skills / Computer Skills',
    soft: 'Soft Skills',
    tailoring: 'Sample Tailoring',
  };

  const DEFAULT_SETTINGS = {
    brandName: 'NovaQuiz',
    centerName: 'RMBJS Computer Training Center',
    subtitle: 'Free bilingual (English & Hindi) online practice tests in IT Skills, Soft Skills, and Sample Tailoring — with auto-resume and daily streak tracking.',
    timerMinutes: 30,
    passPercent: 40,
    questionsPerQuiz: 0, // 0 = Dynamic (uses all uploaded questions in the selected course bank)
    shuffleQuestions: true,
    autoResetNextDay: false,
    supabaseUrl: '',
    supabaseAnonKey: '',
  };

  function getEffectiveQuestionCount(settings, availableCount) {
    const avail = Math.max(0, Number(availableCount || 0));
    if (avail === 0) return 0;
    const limit = settings && settings.questionsPerQuiz !== undefined ? Number(settings.questionsPerQuiz) : 0;
    if (!Number.isFinite(limit) || limit <= 0) return avail;
    return Math.min(avail, Math.round(limit));
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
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

  function normalizeCourseId(course) {
    const raw = String(course || '').trim().toLowerCase();
    if (raw === 'soft' || raw.includes('soft')) return 'soft';
    if (raw === 'tailoring' || raw.includes('tailor')) return 'tailoring';
    return 'it';
  }

  function normalizeQuestion(item, fallbackId) {
    if (!item || typeof item !== 'object') return null;
    const prompt = String(item.prompt ?? item.question ?? '').trim();
    const rawChoices = Array.isArray(item.choices) ? item.choices : (Array.isArray(item.options) ? item.options : null);
    const rawIdx = item.correctIndex ?? item.correctChoiceIndex ?? item.correctAnswer ?? item.correct ?? item.answerIndex ?? item.answer;
    const correctIndex = Number(rawIdx);
    if (!prompt || !rawChoices || rawChoices.length !== 4 || !Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3) {
      return null;
    }
    const choices = rawChoices.map((c) => String(c ?? '').trim());
    if (choices.some((c) => c.length === 0)) return null;
    return {
      id: String(item.id || fallbackId || `q_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`),
      topic: String(item.topic || 'General').trim() || 'General',
      prompt,
      choices,
      correctIndex,
    };
  }

  function validateAndParseQuestionsImport(input) {
    let parsed = input;
    if (typeof input === 'string') {
      try {
        parsed = JSON.parse(input.replace(/^\uFEFF/, ''));
      } catch (err) {
        return {
          ok: false,
          questions: [],
          totalCount: 0,
          validCount: 0,
          invalidCount: 0,
          errors: ['File is not valid JSON.'],
        };
      }
    }

    if (parsed && !Array.isArray(parsed) && typeof parsed === 'object') {
      if (Array.isArray(parsed.questions)) parsed = parsed.questions;
      else if (Array.isArray(parsed.items)) parsed = parsed.items;
      else if (Array.isArray(parsed.data)) parsed = parsed.data;
    }

    if (!Array.isArray(parsed)) {
      return {
        ok: false,
        questions: [],
        totalCount: 0,
        validCount: 0,
        invalidCount: 0,
        errors: ['JSON root must be an array of question objects.'],
      };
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
        errors.push(`Item #${rowNum}: Missing "prompt" (or "question") text.`);
        return;
      }
      if (!rawChoices || rawChoices.length !== 4 || rawChoices.some((c) => !String(c ?? '').trim())) {
        errors.push(`Item #${rowNum}: "choices" (or "options") must contain exactly 4 non-empty strings.`);
        return;
      }
      if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3) {
        errors.push(`Item #${rowNum}: "correctIndex" must be an integer between 0 and 3.`);
        return;
      }

      questions.push({
        id: `imp_${stamp}_${index}`,
        topic: String(item.topic || 'Basic Computer').trim() || 'Basic Computer',
        prompt,
        choices: rawChoices.map((c) => String(c).trim()),
        correctIndex,
      });
    });

    return {
      ok: questions.length > 0 && errors.length === 0 ? true : questions.length > 0,
      strictOk: questions.length > 0 && errors.length === 0,
      questions,
      totalCount: parsed.length,
      validCount: questions.length,
      invalidCount: errors.length,
      errors,
    };
  }

  function getAttemptDateStr(attempt) {
    if (!attempt || typeof attempt !== 'object') return '';
    if (typeof attempt.submittedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(attempt.submittedDate)) {
      return attempt.submittedDate;
    }
    if (attempt.submittedIso) {
      const d = new Date(attempt.submittedIso);
      if (!Number.isNaN(d.getTime())) return getLocalDateStr(d);
    }
    if (attempt.submittedAt) {
      const parsed = new Date(attempt.submittedAt);
      if (!Number.isNaN(parsed.getTime())) return getLocalDateStr(parsed);
    }
    return '';
  }

  function normalizeAttempt(raw, fallbackIdx) {
    if (!raw || typeof raw !== 'object') return null;
    const courseId = normalizeCourseId(raw.courseId || raw.course);
    const total = Math.max(1, Number(raw.total || (Array.isArray(raw.answers) ? raw.answers.length : 1) || 1));
    const score = Math.max(0, Math.min(total, Number(raw.score || 0)));
    const percentage = Number.isFinite(Number(raw.percentage))
      ? Math.max(0, Math.min(100, Math.round(Number(raw.percentage))))
      : Math.round((score / total) * 100);
    const submittedIso = raw.submittedIso || (raw.submittedAt && !Number.isNaN(Date.parse(raw.submittedAt)) ? new Date(raw.submittedAt).toISOString() : new Date().toISOString());
    const submittedDate = getAttemptDateStr({ ...raw, submittedIso }) || getLocalDateStr(new Date(submittedIso));
    const submittedAt = raw.submittedAt || new Date(submittedIso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

    return {
      id: String(raw.id || `att_${Date.now()}_${fallbackIdx || 0}`),
      studentName: String(raw.studentName || raw.student_name || 'Student').trim() || 'Student',
      phone: String(raw.phone || raw.mobile_number || '').trim(),
      courseId,
      course: COURSE_LABELS[courseId] || String(raw.course || 'IT Skills'),
      score,
      total,
      percentage,
      passed: Boolean(raw.passed),
      durationSeconds: Math.max(0, Math.round(Number(raw.durationSeconds ?? raw.duration_seconds ?? 0))),
      submittedAt,
      submittedDate,
      submittedIso,
      answers: Array.isArray(raw.answers || raw.answer_review) ? (raw.answers || raw.answer_review) : [],
      topicBreakdown: Array.isArray(raw.topicBreakdown) ? raw.topicBreakdown : buildTopicBreakdown(raw.answers || raw.answer_review || []),
      syncedToCloud: Boolean(raw.syncedToCloud),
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

    return {
      brandName: String(src.brandName || DEFAULT_SETTINGS.brandName).trim() || DEFAULT_SETTINGS.brandName,
      centerName: String(src.centerName || DEFAULT_SETTINGS.centerName).trim() || DEFAULT_SETTINGS.centerName,
      subtitle: String(src.subtitle || DEFAULT_SETTINGS.subtitle).trim() || DEFAULT_SETTINGS.subtitle,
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
      schemaVersion: 2,
      migratedFrom: null,
      settings: clone(DEFAULT_SETTINGS),
      selectedCourse: 'it',
      activeDate: today,
      courseBanks: {
        it: itBank,
        soft: [],
        tailoring: [],
      },
      bankUpdatedAt: {
        it: '',
        soft: '',
        tailoring: '',
      },
      settingsUpdatedAt: '',
      questions: clone(itBank),
      attempts: [],
      studentSession: null,
      activeQuiz: null,
      localAdminAuth: null,
    };
  }

  function sanitizeCourseBank(list) {
    if (!Array.isArray(list)) return [];
    const out = [];
    list.forEach((q, idx) => {
      const normalized = normalizeQuestion(q, `q_${idx + 1}`);
      if (normalized) out.push(normalized);
    });
    return out;
  }

  function migrateLegacyState(legacyRaw, defaultItQuestions, todayStr) {
    let parsed = legacyRaw;
    if (typeof legacyRaw === 'string') {
      try {
        parsed = JSON.parse(legacyRaw);
      } catch {
        parsed = null;
      }
    }
    const base = createInitialState(defaultItQuestions, todayStr);
    if (!parsed || typeof parsed !== 'object') {
      return base;
    }

    const legacySettings = parsed.settings && typeof parsed.settings === 'object' ? { ...parsed.settings } : {};
    // Never retain hardcoded plaintext legacy PIN or deprecated public Apps Script URL
    delete legacySettings.adminPin;
    delete legacySettings.cloudSyncUrl;

    const mergedSettings = sanitizeSettings({
      ...DEFAULT_SETTINGS,
      ...legacySettings,
      // Upgrade legacy static 50-question cap to dynamic (0 = all uploaded questions)
      questionsPerQuiz: Number(legacySettings.questionsPerQuiz) === 50 ? 0 : legacySettings.questionsPerQuiz,
      // Prevent legacy autoResetNextDay=true from wiping migrated banks unexpectedly on first load
      autoResetNextDay: false,
    });

    const fallbackIt = Array.isArray(parsed.questions) && parsed.questions.length > 0
      ? sanitizeCourseBank(parsed.questions)
      : clone(defaultItQuestions || []);

    const rawBanks = parsed.courseBanks && typeof parsed.courseBanks === 'object' ? parsed.courseBanks : {};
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
      schemaVersion: 2,
      migratedFrom: LEGACY_STORAGE_KEY,
      settings: mergedSettings,
      selectedCourse,
      activeDate: String(parsed.activeDate || todayStr || getLocalDateStr()),
      courseBanks,
      bankUpdatedAt: { it: '', soft: '', tailoring: '' },
      settingsUpdatedAt: '',
      questions: courseBanks[selectedCourse] || [],
      attempts,
      studentSession: null,
      activeQuiz: null,
      localAdminAuth: null,
    };
  }

  function normalizeState(rawState, defaultItQuestions, todayStr) {
    const fallback = createInitialState(defaultItQuestions, todayStr);
    if (!rawState || typeof rawState !== 'object') return fallback;

    const rawBanks = rawState.courseBanks && typeof rawState.courseBanks === 'object' ? rawState.courseBanks : {};
    const courseBanks = {
      it: Array.isArray(rawBanks.it) ? sanitizeCourseBank(rawBanks.it) : clone(defaultItQuestions || []),
      soft: Array.isArray(rawBanks.soft) ? sanitizeCourseBank(rawBanks.soft) : [],
      tailoring: Array.isArray(rawBanks.tailoring) ? sanitizeCourseBank(rawBanks.tailoring) : [],
    };
    const rawUpdated = rawState.bankUpdatedAt && typeof rawState.bankUpdatedAt === 'object' ? rawState.bankUpdatedAt : {};
    const bankUpdatedAt = {
      it: String(rawUpdated.it || ''),
      soft: String(rawUpdated.soft || ''),
      tailoring: String(rawUpdated.tailoring || ''),
    };
    const selectedCourse = normalizeCourseId(rawState.selectedCourse);

    let studentSession = null;
    if (rawState.studentSession && typeof rawState.studentSession === 'object') {
      const name = String(rawState.studentSession.name || '').trim();
      const phone = normalizePhone(rawState.studentSession.phone);
      if (name && phone) {
        studentSession = {
          name,
          phone,
          loggedInAt: rawState.studentSession.loggedInAt || new Date().toISOString(),
        };
      }
    }

    const activeQuiz = restoreActiveQuizState(rawState.activeQuiz);
    let localAdminAuth = null;
    if (rawState.localAdminAuth && rawState.localAdminAuth.salt && rawState.localAdminAuth.hash) {
      localAdminAuth = {
        salt: String(rawState.localAdminAuth.salt),
        hash: String(rawState.localAdminAuth.hash),
        updatedAt: String(rawState.localAdminAuth.updatedAt || ''),
      };
    }

    const normalizedSettings = sanitizeSettings(rawState.settings);
    if ((Number(rawState.schemaVersion || 1) < 2) && normalizedSettings.questionsPerQuiz === 50) {
      normalizedSettings.questionsPerQuiz = 0;
    }

    return {
      schemaVersion: 2,
      migratedFrom: rawState.migratedFrom || null,
      settings: normalizedSettings,
      selectedCourse,
      activeDate: String(rawState.activeDate || todayStr || getLocalDateStr()),
      courseBanks,
      bankUpdatedAt,
      settingsUpdatedAt: String(rawState.settingsUpdatedAt || ''),
      questions: courseBanks[selectedCourse] || [],
      attempts: Array.isArray(rawState.attempts)
        ? rawState.attempts.map((a, idx) => normalizeAttempt(a, idx)).filter(Boolean)
        : [],
      studentSession,
      activeQuiz,
      localAdminAuth,
    };
  }

  function applyNextDayAutoReset(state, todayStr) {
    const today = todayStr || getLocalDateStr();
    if (!state || typeof state !== 'object') {
      return { state, didReset: false };
    }
    const shouldReset = Boolean(state.settings && state.settings.autoResetNextDay) &&
      Boolean(state.activeDate) &&
      state.activeDate !== today;

    if (!shouldReset) {
      if (!state.activeDate) state.activeDate = today;
      return { state, didReset: false };
    }

    // Preserve attempts, studentSession, settings, and localAdminAuth
    const nextState = {
      ...state,
      activeDate: today,
      courseBanks: { it: [], soft: [], tailoring: [] },
      bankUpdatedAt: { it: '', soft: '', tailoring: '' },
      questions: [],
      activeQuiz: null,
    };
    return { state: nextState, didReset: true };
  }

  function applyCloudSyncPayload(state, cloudPayload) {
    if (!state || typeof state !== 'object' || !cloudPayload || typeof cloudPayload !== 'object') {
      return { state, changed: false };
    }

    const nextCourseBanks = {
      it: Array.isArray(state.courseBanks && state.courseBanks.it) ? [...state.courseBanks.it] : [],
      soft: Array.isArray(state.courseBanks && state.courseBanks.soft) ? [...state.courseBanks.soft] : [],
      tailoring: Array.isArray(state.courseBanks && state.courseBanks.tailoring) ? [...state.courseBanks.tailoring] : [],
    };
    const nextBankUpdatedAt = {
      it: String((state.bankUpdatedAt && state.bankUpdatedAt.it) || ''),
      soft: String((state.bankUpdatedAt && state.bankUpdatedAt.soft) || ''),
      tailoring: String((state.bankUpdatedAt && state.bankUpdatedAt.tailoring) || ''),
    };

    let changed = false;
    let nextActiveDate = state.activeDate;
    const remoteBanks = cloudPayload.banksByCourse && typeof cloudPayload.banksByCourse === 'object'
      ? cloudPayload.banksByCourse
      : {};

    ['it', 'soft', 'tailoring'].forEach((cid) => {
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
    const remoteSet = cloudPayload.portalSettings && typeof cloudPayload.portalSettings === 'object'
      ? cloudPayload.portalSettings
      : null;

    if (remoteSet && remoteSet.settings && typeof remoteSet.settings === 'object') {
      const remoteSetTs = Date.parse(remoteSet.updatedAt || '') || 0;
      const localSetTs = Date.parse(nextSettingsUpdatedAt || '') || 0;
      if (!localSetTs || remoteSetTs >= localSetTs) {
        const src = remoteSet.settings;
        nextSettings = sanitizeSettings({
          ...state.settings,
          centerName: src.centerName ?? state.settings.centerName,
          subtitle: src.subtitle ?? state.settings.subtitle,
          timerMinutes: src.timerMinutes ?? state.settings.timerMinutes,
          passPercent: src.passPercent ?? state.settings.passPercent,
          questionsPerQuiz: src.questionsPerQuiz ?? state.settings.questionsPerQuiz,
          shuffleQuestions: src.shuffleQuestions ?? state.settings.shuffleQuestions,
          autoResetNextDay: src.autoResetNextDay ?? state.settings.autoResetNextDay,
          supabaseUrl: state.settings.supabaseUrl,
          supabaseAnonKey: state.settings.supabaseAnonKey,
        });
        if (remoteSet.updatedAt) nextSettingsUpdatedAt = String(remoteSet.updatedAt);
        changed = true;
      }
    }

    if (!changed) {
      return { state, changed: false };
    }

    const selectedCourse = normalizeCourseId(state.selectedCourse);
    const nextState = {
      ...state,
      settings: nextSettings,
      activeDate: nextActiveDate,
      courseBanks: nextCourseBanks,
      bankUpdatedAt: nextBankUpdatedAt,
      settingsUpdatedAt: nextSettingsUpdatedAt,
      questions: nextCourseBanks[selectedCourse] || [],
    };
    return { state: nextState, changed: true };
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
        const legacyRaw = storage && storage.getItem(LEGACY_STORAGE_KEY);
        if (legacyRaw) {
          state = migrateLegacyState(legacyRaw, defaultItQuestions, today);
          migrated = true;
        } else {
          state = createInitialState(defaultItQuestions, today);
        }
      }
    } catch {
      state = createInitialState(defaultItQuestions, today);
    }

    const resetResult = applyNextDayAutoReset(state, today);
    state = resetResult.state;

    if (storage && (migrated || resetResult.didReset || !storage.getItem(STORAGE_KEY))) {
      try {
        storage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch {
        // Ignore storage quota errors in restricted environments
      }
    }

    return { state, migrated, didReset: resetResult.didReset };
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

  function createActiveQuizState({ student, courseId, questionPool, settings, randomFn, now }) {
    const pool = Array.isArray(questionPool) ? questionPool : [];
    const safeCourse = normalizeCourseId(courseId);
    const limit = getEffectiveQuestionCount(settings, pool.length);
    const ordered = settings && settings.shuffleQuestions ? shuffleArray(pool, randomFn) : [...pool];
    const selectedQuestions = ordered.slice(0, limit);
    const totalSeconds = Math.max(60, Math.round((Number(settings && settings.timerMinutes) || 30) * 60));
    const ts = typeof now === 'number' ? now : Date.now();

    return {
      version: 1,
      student: {
        name: String(student.name || '').trim(),
        phone: normalizePhone(student.phone),
      },
      course: safeCourse,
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

  function restoreActiveQuizState(raw) {
    if (!raw || typeof raw !== 'object') return null;
    if (!raw.student || !raw.student.name || !normalizePhone(raw.student.phone)) return null;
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

    const currentIndex = Math.max(0, Math.min(total - 1, Math.round(Number(raw.currentIndex ?? 0))));
    return {
      version: 1,
      student: {
        name: String(raw.student.name).trim(),
        phone: normalizePhone(raw.student.phone),
      },
      course: normalizeCourseId(raw.course),
      questions: clone(raw.questions),
      questionOrder: Array.isArray(raw.questionOrder) ? [...raw.questionOrder] : raw.questions.map((q) => q.id),
      answers,
      markedForReview,
      currentIndex,
      totalSeconds: Math.max(remainingSeconds, Math.round(Number(raw.totalSeconds ?? remainingSeconds))),
      remainingSeconds,
      startedAt: Number(raw.startedAt || Date.now()),
      lastSavedTimestamp: Number(raw.lastSavedTimestamp || Date.now()),
    };
  }

  function tickActiveQuizTimer(activeQuiz, nowTs) {
    if (!activeQuiz) return { activeQuiz: null, expired: false };
    const nextRemaining = Math.max(0, Number(activeQuiz.remainingSeconds || 0) - 1);
    const updated = {
      ...activeQuiz,
      remainingSeconds: nextRemaining,
      lastSavedTimestamp: typeof nowTs === 'number' ? nowTs : Date.now(),
    };
    return {
      activeQuiz: updated,
      expired: nextRemaining <= 0,
    };
  }

  function buildTopicBreakdown(answerRecords) {
    if (!Array.isArray(answerRecords) || answerRecords.length === 0) return [];
    const map = new Map();
    answerRecords.forEach((item) => {
      const topic = String(item.topic || 'General').trim() || 'General';
      if (!map.has(topic)) {
        map.set(topic, { topic, correct: 0, total: 0, percentage: 0 });
      }
      const entry = map.get(topic);
      entry.total += 1;
      if (item.selected === item.correctIndex) entry.correct += 1;
    });
    return Array.from(map.values()).map((entry) => ({
      ...entry,
      percentage: entry.total > 0 ? Math.round((entry.correct / entry.total) * 100) : 0,
    }));
  }

  function evaluateQuizAttempt({
    student,
    courseId,
    questions,
    answers,
    markedForReview,
    passPercent,
    totalSeconds,
    remainingSeconds,
    now,
  }) {
    const safeCourse = normalizeCourseId(courseId);
    const qList = Array.isArray(questions) ? questions : [];
    const ansList = Array.isArray(answers) ? answers : [];
    const markList = Array.isArray(markedForReview) ? markedForReview : [];

    let score = 0;
    const answerRecords = qList.map((q, i) => {
      const selected = ansList[i] !== undefined && ansList[i] !== null ? Number(ansList[i]) : null;
      const isCorrect = selected === q.correctIndex;
      if (isCorrect) score += 1;
      return {
        id: q.id || `q_${i + 1}`,
        topic: q.topic || 'General',
        prompt: q.prompt,
        choices: [...q.choices],
        selected,
        correctIndex: q.correctIndex,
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
    const idSuffix = Math.random().toString(36).slice(2, 6).toUpperCase();
    const id = `NQ-${submittedDate.replace(/-/g, '')}-${String(ts.getTime()).slice(-5)}${idSuffix}`;

    return {
      id,
      studentName: String(student && student.name ? student.name : 'Student').trim(),
      phone: normalizePhone(student && student.phone) || String((student && student.phone) || ''),
      courseId: safeCourse,
      course: COURSE_LABELS[safeCourse] || 'IT Skills',
      score,
      total,
      percentage,
      passed,
      durationSeconds: dur,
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
      if (prev && addDaysToDateStr(prev, 1) === d) {
        run += 1;
      } else {
        run = 1;
      }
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

    return {
      currentStreak,
      longestStreak,
      hasCompletedToday,
      activeDates: sortedDates,
    };
  }

  function computeStudentActivitySummary(allAttempts, phone, todayStr, calendarDays) {
    const today = todayStr || getLocalDateStr();
    const targetPhone = normalizePhone(phone) || String(phone || '').trim();
    const daysCount = Math.max(7, Number(calendarDays) || 14);

    const studentAttempts = (allAttempts || [])
      .filter((a) => {
        if (!targetPhone) return false;
        const ap = normalizePhone(a.phone) || String(a.phone || '').trim();
        return ap === targetPhone;
      })
      .sort((a, b) => {
        const ta = Date.parse(a.submittedIso || '') || 0;
        const tb = Date.parse(b.submittedIso || '') || 0;
        return tb - ta;
      });

    const todayAttempts = studentAttempts.filter((a) => getAttemptDateStr(a) === today);
    const todayQuizzes = todayAttempts.length;
    const todayQuestions = todayAttempts.reduce((sum, a) => sum + Number(a.total || 0), 0);
    const todayAvgPercent = todayQuizzes > 0
      ? Math.round(todayAttempts.reduce((sum, a) => sum + Number(a.percentage || 0), 0) / todayQuizzes)
      : 0;
    const todayTimeSeconds = todayAttempts.reduce((sum, a) => sum + Number(a.durationSeconds || 0), 0);
    const todayPassed = todayAttempts.filter((a) => a.passed).length;

    const totalQuizzes = studentAttempts.length;
    const totalQuestions = studentAttempts.reduce((sum, a) => sum + Number(a.total || 0), 0);
    const overallAvgPercent = totalQuizzes > 0
      ? Math.round(studentAttempts.reduce((sum, a) => sum + Number(a.percentage || 0), 0) / totalQuizzes)
      : 0;
    const bestPercent = totalQuizzes > 0
      ? Math.max(...studentAttempts.map((a) => Number(a.percentage || 0)))
      : 0;
    const totalTimeSeconds = studentAttempts.reduce((sum, a) => sum + Number(a.durationSeconds || 0), 0);

    const streak = computeDailyStreak(studentAttempts, today);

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
      const avg = list.length > 0
        ? Math.round(list.reduce((s, a) => s + Number(a.percentage || 0), 0) / list.length)
        : 0;
      calendar.push({
        date,
        count: list.length,
        passedCount: list.filter((a) => a.passed).length,
        avgPercent: avg,
      });
    }

    const historyByDate = Array.from(byDateMap.entries())
      .sort((a, b) => (a[0] < b[0] ? 1 : -1))
      .map(([date, attempts]) => ({ date, attempts }));

    return {
      phone: targetPhone,
      streak,
      todayStats: {
        date: today,
        quizzesCompleted: todayQuizzes,
        questionsPracticed: todayQuestions,
        averageScorePercent: todayAvgPercent,
        timeSpentSeconds: todayTimeSeconds,
        passedCount: todayPassed,
      },
      overallStats: {
        quizzesCompleted: totalQuizzes,
        questionsPracticed: totalQuestions,
        averageScorePercent: overallAvgPercent,
        bestScorePercent: bestPercent,
        timeSpentSeconds: totalTimeSeconds,
      },
      calendar,
      historyByDate,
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

      if (courseFilter !== 'All') {
        const cid = normalizeCourseId(a.courseId || a.course);
        if (cid !== courseFilter) return false;
      }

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
      const key = normalizePhone(a.phone) || String(a.studentName || '').trim().toLowerCase();
      if (key) uniqueStudents.add(key);
    });
    const averageScorePercent = totalAttempts > 0
      ? Math.round(list.reduce((s, a) => s + Number(a.percentage || 0), 0) / totalAttempts)
      : 0;
    const passRatePercent = totalAttempts > 0
      ? Math.round((list.filter((a) => a.passed).length / totalAttempts) * 100)
      : 0;

    return {
      activeStudents: uniqueStudents.size,
      totalAttempts,
      averageScorePercent,
      passRatePercent,
    };
  }

  function buildResultsCsv(attempts) {
    const headers = [
      'Attempt ID',
      'Student Name',
      'Mobile Number',
      'Course',
      'Score',
      'Total',
      'Percentage',
      'Status',
      'Duration (Seconds)',
      'Submitted Date',
      'Submitted At',
    ];
    const escapeCsv = (val) => `"${String(val == null ? '' : val).replace(/"/g, '""')}"`;
    const rows = (attempts || []).map((a) => [
      a.id || '',
      a.studentName || '',
      a.phone || '',
      a.course || COURSE_LABELS[a.courseId] || 'IT Skills',
      a.score ?? 0,
      a.total ?? 0,
      `${a.percentage ?? 0}%`,
      a.passed ? 'PASS' : 'FAIL',
      a.durationSeconds ?? 0,
      getAttemptDateStr(a),
      a.submittedAt || '',
    ].map(escapeCsv).join(','));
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

  function getSubtleCrypto() {
    if (typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.subtle) {
      return globalThis.crypto;
    }
    return null;
  }

  function generateSaltHex(bytesLen) {
    const len = bytesLen || 16;
    const cryptoObj = getSubtleCrypto();
    const arr = new Uint8Array(len);
    if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
      cryptoObj.getRandomValues(arr);
    } else {
      for (let i = 0; i < len; i += 1) arr[i] = Math.floor(Math.random() * 256);
    }
    return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  async function hashPasscode(passcode, existingSalt) {
    const salt = existingSalt || generateSaltHex(16);
    const cryptoObj = getSubtleCrypto();
    if (!cryptoObj || !cryptoObj.subtle) {
      throw new Error('WebCrypto SHA-256 is required to hash passcode securely.');
    }
    const enc = new TextEncoder().encode(`${salt}:${String(passcode)}`);
    const digest = await cryptoObj.subtle.digest('SHA-256', enc);
    const hash = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
    return { salt, hash };
  }

  async function verifyPasscode(passcode, authRecord) {
    if (!authRecord || !authRecord.salt || !authRecord.hash) return false;
    const { hash } = await hashPasscode(passcode, authRecord.salt);
    return hash === authRecord.hash;
  }

  return {
    LEGACY_STORAGE_KEY,
    STORAGE_KEY,
    COURSE_LABELS,
    COURSE_FULL_LABELS,
    DEFAULT_SETTINGS,
    getEffectiveQuestionCount,
    getLocalDateStr,
    addDaysToDateStr,
    normalizePhone,
    normalizeCourseId,
    normalizeQuestion,
    validateAndParseQuestionsImport,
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
    hashPasscode,
    verifyPasscode,
  };
}));
