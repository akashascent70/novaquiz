# NovaQuiz – Free Online Quiz & Practice Tests

Created by **Kuldeep Kumar Yadav** for **RMBJS Computer Training Center**, **NovaQuiz** is a fast, mobile-first, SEO-optimized bilingual (English & Hindi) online assessment portal.

## Tracks & Features

- **IT Skills / Computer Skills (`it`)**: 50 bilingual English + Hindi questions across 5 core modules (*Keyboard Shortcuts*, *Computer Fundamentals*, *Internet & Email*, *Hardware & Software*, *MS Office*).
- **Soft Skills (`soft`)**: Configurable training-center assessment track (starts empty until imported by instructors).
- **Sample Tailoring (`tailoring`)**: Configurable vocational assessment track (starts empty until imported by instructors).
- **Persistent Session & Anti-Drop Auto-Resume**: Automatically saves course, question order, current index, answers, marked-for-review flags, and remaining timer across phone calls, refreshes, and Back navigation.
- **My Daily Activity Dashboard**: Daily streak counter, today's quiz stats, 14-day practice calendar, answer key review, and printable `novaquiz_certificate_<id>.pdf` score cards.
- **Admin Dashboard & Daily Analytics**: Date/course filters, daily active students, `novaquiz_student_results_<date>.csv` export, JSON question bank import/export (`novaquiz_<course>_questions.json`), optional next-day auto-reset (preserving student records), and Supabase RLS integration.

## Project Structure

- `/` (`index.html`), `/it-skills-quiz/`, `/soft-skills-quiz/`, `/sample-tailoring-quiz/`, `/study-guide/`, `/faq/`, `/404.html`
- `assets/css/novaquiz.css` — Compiled & minified Tailwind CSS + custom rules (no CDN bloat)
- `assets/js/novaquiz-core.js` — Pure scoring, storage migration (`rmbjs_quiz_github_v3` → `novaquiz_app_state_v1`), streak & analytics logic
- `assets/js/novaquiz-questions-it.js` — 50 bilingual IT Skills questions
- `assets/js/novaquiz-app.js` — Quiz engine, session resilience, Daily Activity & Admin UI
- `assets/js/novaquiz-supabase.js` — Optional authenticated Supabase REST & Edge Function integration
- `supabase/schema.sql`, `supabase/migrations/`, `supabase/functions/submit-quiz-attempt/` — Secure Postgres/RLS & Edge Function backend

## Local Development & Tests

```bash
npm install
npm run build      # Compiles & minifies assets/css/novaquiz.css
npm run test:unit  # Runs Node unit tests
npm run test:seo   # Audits links, canonicals, sitemap.xml, robots.txt, JSON-LD, secrets
npm run test:e2e   # Runs Playwright headless Chromium end-to-end suite
```

## Security Notes

- Legacy unauthenticated Google Apps Script endpoints (`google_sheets_backend.txt`) have been removed.
- No default Admin PIN or secret keys exist in client source code.
- See [`SECURE_BACKEND_SETUP.md`](./SECURE_BACKEND_SETUP.md) to connect Supabase Auth + RLS + Edge Function submissions.
