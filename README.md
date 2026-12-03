# RMBJS Skill Assessment

A static training-center assessment app for:
- IT Skills / Computer Skills
- Soft Skills
- Sample Tailoring

## Existing IT question bank

The original 50 IT Skills questions and their correct-answer indices are preserved exactly. Soft Skills and Sample Tailoring banks are intentionally empty until the center uploads its own question files.

## Run locally

Open `index.html` in a modern browser or deploy the folder to GitHub Pages.

## Upload questions

Open Admin Panel → Questions Bank, choose the course bank, then use **Import JSON (Replace)**. Uploads replace only the selected course bank, not the other two banks.

JSON format: an array of objects with `prompt` (or `question`), `choices` (or `options`, exactly four entries), and `correctIndex` (0–3). An optional `topic` is supported.

## Important security status

Student results are currently stored in the current browser only. The legacy public Google Apps Script sync was disabled because it exposed student records. The Supabase SQL foundation and setup instructions are in `supabase/schema.sql` and `SECURE_BACKEND_SETUP.md`; the secure backend is not yet connected. The current browser-side Admin PIN is not secure authentication.
