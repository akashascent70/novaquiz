-- NovaQuiz (powered by RMBJS Computer Training Center)
-- Secure backend foundation (Supabase/Postgres)
-- Run in Supabase SQL Editor. Do NOT expose the service_role key in browser code.

create extension if not exists pgcrypto;

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  student_name text not null check (char_length(student_name) between 1 and 120),
  mobile_number text not null check (mobile_number ~ '^[0-9]{10}$'),
  course_id text not null check (course_id in ('it', 'soft', 'tailoring')),
  score integer not null check (score >= 0),
  total integer not null check (total > 0 and score <= total),
  percentage numeric(5,2) not null check (percentage >= 0 and percentage <= 100),
  passed boolean not null,
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  submitted_at timestamptz not null default now(),
  answer_review jsonb not null default '[]'::jsonb
);

-- Safe idempotent migration if upgrading from earlier schema
alter table public.quiz_attempts
  add column if not exists duration_seconds integer not null default 0;

create index if not exists quiz_attempts_submitted_at_idx
  on public.quiz_attempts (submitted_at desc);
create index if not exists quiz_attempts_course_idx
  on public.quiz_attempts (course_id);
create index if not exists quiz_attempts_mobile_idx
  on public.quiz_attempts (mobile_number, submitted_at desc);

alter table public.admin_users enable row level security;
alter table public.quiz_attempts enable row level security;

-- Remove broad default grants. Admins are explicitly allow-listed in admin_users.
revoke all on public.admin_users from anon, authenticated;
revoke all on public.quiz_attempts from anon, authenticated;
grant select on public.admin_users to authenticated;
grant select, delete on public.quiz_attempts to authenticated;
grant select, insert, update, delete on public.admin_users to service_role;
grant select, insert, update, delete on public.quiz_attempts to service_role;

drop policy if exists "Admins can read their own admin membership" on public.admin_users;
create policy "Admins can read their own admin membership"
  on public.admin_users for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "Admins can read quiz attempts" on public.quiz_attempts;
create policy "Admins can read quiz attempts"
  on public.quiz_attempts for select to authenticated
  using (exists (
    select 1 from public.admin_users au where au.user_id = auth.uid()
  ));

drop policy if exists "Admins can delete quiz attempts" on public.quiz_attempts;
create policy "Admins can delete quiz attempts"
  on public.quiz_attempts for delete to authenticated
  using (exists (
    select 1 from public.admin_users au where au.user_id = auth.uid()
  ));

-- Intentionally no anon/authenticated INSERT policy. Student submissions must go
-- through the server-side Edge Function (submit-quiz-attempt) using service_role
-- plus payload validation / optional Turnstile CAPTCHA / rate limiting.
-- Never place service_role in browser JS, HTML, GitHub, or any public client bundle.

create table if not exists public.course_banks (
  course_id text primary key check (course_id in ('it', 'soft', 'tailoring')),
  questions jsonb not null default '[]'::jsonb check (jsonb_typeof(questions) = 'array'),
  active_date text not null default '',
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

create table if not exists public.portal_settings (
  id text primary key default 'default' check (id = 'default'),
  settings jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object'),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

alter table public.course_banks enable row level security;
alter table public.portal_settings enable row level security;

revoke all on public.course_banks from anon, authenticated;
revoke all on public.portal_settings from anon, authenticated;
grant select on public.course_banks to anon;
grant select, insert, update, delete on public.course_banks to authenticated;
grant select, insert, update, delete on public.course_banks to service_role;
grant select on public.portal_settings to anon;
grant select, insert, update, delete on public.portal_settings to authenticated;
grant select, insert, update, delete on public.portal_settings to service_role;

drop policy if exists "Public can read course banks" on public.course_banks;
create policy "Public can read course banks"
  on public.course_banks for select to anon, authenticated
  using (true);

drop policy if exists "Admins can insert course banks" on public.course_banks;
create policy "Admins can insert course banks"
  on public.course_banks for insert to authenticated
  with check (exists (
    select 1 from public.admin_users au where au.user_id = auth.uid()
  ));

drop policy if exists "Admins can update course banks" on public.course_banks;
create policy "Admins can update course banks"
  on public.course_banks for update to authenticated
  using (exists (
    select 1 from public.admin_users au where au.user_id = auth.uid()
  ))
  with check (exists (
    select 1 from public.admin_users au where au.user_id = auth.uid()
  ));

drop policy if exists "Admins can delete course banks" on public.course_banks;
create policy "Admins can delete course banks"
  on public.course_banks for delete to authenticated
  using (exists (
    select 1 from public.admin_users au where au.user_id = auth.uid()
  ));

drop policy if exists "Public can read portal settings" on public.portal_settings;
create policy "Public can read portal settings"
  on public.portal_settings for select to anon, authenticated
  using (true);

drop policy if exists "Admins can insert portal settings" on public.portal_settings;
create policy "Admins can insert portal settings"
  on public.portal_settings for insert to authenticated
  with check (exists (
    select 1 from public.admin_users au where au.user_id = auth.uid()
  ));

drop policy if exists "Admins can update portal settings" on public.portal_settings;
create policy "Admins can update portal settings"
  on public.portal_settings for update to authenticated
  using (exists (
    select 1 from public.admin_users au where au.user_id = auth.uid()
  ))
  with check (exists (
    select 1 from public.admin_users au where au.user_id = auth.uid()
  ));

drop policy if exists "Admins can delete portal settings" on public.portal_settings;
create policy "Admins can delete portal settings"
  on public.portal_settings for delete to authenticated
  using (exists (
    select 1 from public.admin_users au where au.user_id = auth.uid()
  ));
