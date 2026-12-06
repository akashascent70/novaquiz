# QuizSthal — Learn. Practice. Achieve.

A 100% free, ultra-lightweight educational platform featuring structured `roadmap.sh`-style learning paths in simple Hindi & Hinglish, Student Quizzes, a flagship **30 Days Computer Challenge**, a **Complete MS Office Course**, Student Dashboard, Admin Panel, and downloadable Landscape A4 PDF certificates with public QR verification.

## Primary Student Sections

1. **Student Quiz (`/quiz/`)**:
   - Preserves all IT Skills (50 & 100 bilingual questions), Soft Skills (100 questions), and Tailoring (100 questions) banks plus Computer Fundamentals Mock Tests and Course Final Assessments.
   - Live quiz engine with question palette, countdown timer, mark for review, auto-resume, server-side score calculation (`submit-quiz-attempt`), and answer review.
2. **Learning Path (`/learn/`)**:
   - **Computer Basics: Zero to Hero** (`/learn/computer-basics/`, 7 modules, 18 lessons + Final Exam)
   - **30 Days Computer Challenge** (`/learn/30-days-challenge/`, 4 weeks, 30 sequential days with anti-cheat verification + Day 30 Final Exam)
   - **Complete MS Office Course** (`/learn/ms-office/`, Word, Excel, PowerPoint — 24 practical lessons + Final Exam)
   - **Other Existing Courses** (`/learn/other-courses/`, IT Skills, Soft Skills, Tailoring, Typing Mastery, Digital Literacy)

## Certificates & Public Verification

- Landscape A4 PDF certificates generated client-side with `jsPDF` + `qrcode-generator` (lazy-loaded on demand) featuring unique `QS-YYYY-NNNNNN` IDs and scannable QR codes.
- Public verification at `/verify/` and `/verify/<certificate_id>` showing Certificate ID, Student Name, Course Name, Issue Date, Score/Grade, and Status (`Valid` or `Revoked`) with zero PII exposure.

## 100% Free Hosting & Deployment Architecture

- **Source Control Only:** GitHub (`https://github.com/akashascent70/quizsthal`) — NOT hosted on GitHub Pages.
- **Hosting + Free SSL + Custom-Domain Ready:** Cloudflare Pages (`quizsthal.pages.dev`) driven by `SITE_URL` environment variable (`_headers` + `_redirects`).
- **Database, Auth & Serverless Functions:** Supabase Free (PostgreSQL + Auth + RLS + Deno Edge Functions in `supabase/`).

## Build & QA Commands

```bash
npm install
npm run build       # Generates pages, sitemap, robots.txt & compiles quizsthal.css
npm run test:unit   # Node unit tests (core logic, curriculum integrity, anti-cheat)
npm run test:seo    # SEO URLs, page metadata, nav structure & security audit
npm run test:branding # Repository-wide branding audit; reports preserved migration/storage compatibility references
npm run test:e2e    # Full Playwright E2E suite (desktop + mobile)
```
