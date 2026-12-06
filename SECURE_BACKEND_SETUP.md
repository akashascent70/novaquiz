# QuizSthal — 100% Free Backend & Hosting Setup (Supabase Free + Cloudflare Pages)

## Zero-Cost Stack Overview

- **Source Control Only:** GitHub (`https://github.com/akashascent70/quizsthal`) — DO NOT host on `*.github.io`.
- **Static Hosting + Free HTTPS + Free SSL:** **Cloudflare Pages** (project name `quizsthal`, e.g. `https://quizsthal.pages.dev`) with Universal SSL.
- **Custom Domain Ready:** Set the `SITE_URL` environment variable at build time (default `https://quizsthal.pages.dev`) to automatically update canonical links, `sitemap.xml`, `robots.txt`, Open Graph tags, auth redirects, and certificate QR verification URLs.
- **Database, Auth & Serverless Functions:** **Supabase Free Tier** (PostgreSQL + Row Level Security + Auth + Deno Edge Functions).

## Steps to Apply Database Schema & Edge Functions

1. **Apply Idempotent Schema & Migrations:**
   Run [`supabase/schema.sql`](./supabase/schema.sql) (or apply migrations in `supabase/migrations/`) inside your Supabase SQL Editor. All existing records in `admin_users`, `quiz_attempts`, `course_banks`, and `portal_settings` are preserved intact.
2. **Allow-List Admin Account:**
   Ensure your admin Auth User UUID exists in `public.admin_users`:
   ```sql
   insert into public.admin_users (user_id)
   values ('YOUR_AUTH_USER_UUID')
   on conflict do nothing;
   ```
3. **Deploy All 6 Edge Functions:**
   ```bash
   supabase functions deploy student-register
   supabase functions deploy fetch-quiz-paper
   supabase functions deploy submit-quiz-attempt
   supabase functions deploy complete-lesson
   supabase functions deploy issue-certificate
   supabase functions deploy verify-certificate
   ```
   Supabase automatically injects `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` inside the Edge Function runtime.
4. **Configure Public Client Settings:**
   Copy `.env.example` to `.env` for local builds or set `SITE_URL` in Cloudflare Pages Environment Variables. Only **Supabase Project URL** and **Publishable / Anon Key** belong in `assets/js/quizsthal-config.js` — never commit `service_role` or `sb_secret_` keys.
