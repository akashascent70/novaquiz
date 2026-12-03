# NovaQuiz — Secure Backend Setup (Supabase + RLS)

## Current Security Architecture

- Course-specific question banks are separated for **IT Skills**, **Soft Skills**, and **Sample Tailoring**.
- All 50 bilingual IT Skills questions are preserved verbatim.
- The legacy unauthenticated Google Apps Script endpoint (`google_sheets_backend.txt`) has been permanently removed.
- Client-side local admin fallback uses a first-time browser setup passcode stored only as a salted **SHA-256** hash (`crypto.subtle`) — no default PIN is shipped in source code.
- When Supabase is not configured, student attempts and daily activity continue working offline in browser `localStorage` (`novaquiz_app_state_v1`, automatically migrating any legacy records from `rmbjs_quiz_github_v3`).

## Steps to Connect Multi-Device Supabase Backend

1. **Create a Supabase project** (free tier).
2. **Apply Database Schema & RLS**:
   Run [`supabase/schema.sql`](./supabase/schema.sql) (or [`supabase/migrations/20261203000001_novaquiz_schema.sql`](./supabase/migrations/20261203000001_novaquiz_schema.sql)) in the Supabase SQL Editor.
3. **Create Admin User & Allow-List**:
   Create an admin account in **Supabase Authentication → Users**, copy its User UUID, and insert it into `public.admin_users`:
   ```sql
   insert into public.admin_users (user_id)
   values ('YOUR_AUTH_USER_UUID');
   ```
4. **Deploy the Submission Edge Function**:
   Deploy [`supabase/functions/submit-quiz-attempt/index.ts`](./supabase/functions/submit-quiz-attempt/index.ts):
   ```bash
   supabase functions deploy submit-quiz-attempt
   ```
   Optional: set `TURNSTILE_SECRET_KEY` in Edge Function secrets if you enable Cloudflare Turnstile verification.
   Supabase automatically injects `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` inside the Edge Function runtime.
5. **Connect the Frontend**:
   Add only your **Supabase Project URL** and **Publishable / Anon Key** either in [`assets/js/novaquiz-config.js`](./assets/js/novaquiz-config.js) or inside **Admin Panel → Settings & Backend**.

## Secret Handling Rules

- **Safe for browser clients (with RLS enabled):** Supabase Project URL and Publishable / Anon Key.
- **Strictly Server-Side Only:** `service_role` key, database passwords, and `TURNSTILE_SECRET_KEY`. Never commit them to GitHub, HTML, or client JS.
