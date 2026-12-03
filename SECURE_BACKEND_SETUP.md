# RMBJS Quiz — Secure Backend Setup

## Current implementation status

- Course-specific question banks are now separated for IT Skills, Soft Skills, and Sample Tailoring.
- The existing 50 IT Skills questions are retained unchanged.
- The old public Google Apps Script endpoint has been disabled in the front end. It previously returned all student rows from `doGet()` and was not suitable for private student records.
- Quiz attempts currently remain in the browser's local storage. They are **not** shared across devices.
- The existing Admin PIN is still a browser-side legacy gate, not real authentication. Do not treat it as secure and do not rely on it to protect student records.
- Supabase SQL foundation is in `supabase/schema.sql`. It is not yet connected to the app.

## What is required to finish secure multi-device storage

1. Create a Supabase project.
2. Run `supabase/schema.sql` in the Supabase SQL Editor.
3. Create the admin account using Supabase Authentication.
4. Add that account's UUID to `public.admin_users` using the SQL Editor:

   ```sql
   insert into public.admin_users (user_id)
   values ('YOUR_AUTH_USER_UUID');
   ```

5. Deploy a Supabase Edge Function for student submissions. The function must validate the payload, apply rate limiting/CAPTCHA, and insert using the server-side `service_role` key. Do not create an anonymous INSERT policy on `quiz_attempts`.
6. Connect the browser app to Supabase Auth for the admin dashboard and call the Edge Function for student submissions.
7. Test that anonymous visitors cannot read or delete results, authenticated non-admins cannot read results, and only allow-listed admins can view/delete results.

## Secrets

- The Supabase project URL and publishable/anon key can be used in the public client when RLS is correctly configured.
- The `service_role` key is a secret. Keep it only in Supabase Edge Function secrets. Never paste it into `index.html`, GitHub, or chat.

## Before production

The current front end is a static GitHub Pages app. The secure backend integration is a separate required deployment step; this project must not be described as having secure multi-device results until that step is completed and tested.
