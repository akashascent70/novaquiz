-- QuizSthal — Complete Idempotent PostgreSQL + RLS Setup Script
-- Safe to run on both fresh Supabase projects and existing QuizSthal/legacy databases.
-- Preserves all existing records in admin_users, quiz_attempts, course_banks, and portal_settings.
-- Never place service_role or sb_secret_ keys in client JS, HTML, or GitHub.

create extension if not exists pgcrypto;

create sequence if not exists public.certificate_serial_seq start with 101 increment by 1;

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_quizsthal_admin(uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    coalesce(uid, auth.uid()) = auth.uid()
    and exists (
      select 1 from public.admin_users au where au.user_id = auth.uid()
    );
$$;

create or replace function public.get_student_account_status(uid uuid default auth.uid())
returns text
language sql
stable
security definer
set search_path = public
as $$
  select sp.account_status
  from public.student_profiles sp
  where sp.id = auth.uid()
    and (uid is null or uid = auth.uid())
  limit 1;
$$;

alter table public.admin_users enable row level security;
revoke all on public.admin_users from anon, authenticated;
grant select on public.admin_users to authenticated;
grant select, insert, update, delete on public.admin_users to service_role;

drop policy if exists "Admins can read their own admin membership" on public.admin_users;
create policy "Admins can read their own admin membership"
  on public.admin_users for select to authenticated
  using (user_id = auth.uid());

-- Student Profiles (synced automatically via auth trigger + student-register Edge Function)
create table if not exists public.student_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 120),
  email text not null,
  mobile_number text check (mobile_number is null or mobile_number ~ '^[0-9]{10}$'),
  role text not null default 'student' check (role in ('student', 'admin')),
  account_status text not null default 'active' check (account_status in ('active', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_login_at timestamptz
);

create unique index if not exists student_profiles_email_uidx on public.student_profiles (lower(email));
create unique index if not exists student_profiles_mobile_uidx on public.student_profiles (mobile_number) where mobile_number is not null;
create index if not exists student_profiles_created_at_idx on public.student_profiles (created_at desc);

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
  v_mobile text;
  v_email text;
begin
  v_email := coalesce(nullif(trim(new.email), ''), new.id::text || '@student.quizsthal.local');
  v_name := coalesce(
    nullif(trim(new.raw_user_meta_data->>'full_name'), ''),
    nullif(trim(new.raw_user_meta_data->>'name'), ''),
    split_part(v_email, '@', 1)
  );
  if char_length(v_name) < 2 then v_name := 'Student User'; end if;
  v_mobile := nullif(regexp_replace(coalesce(new.raw_user_meta_data->>'mobile_number', ''), '\D', '', 'g'), '');
  if v_mobile is not null and v_mobile !~ '^[0-9]{10}$' then v_mobile := null; end if;

  insert into public.student_profiles (id, full_name, email, mobile_number, role, account_status)
  values (new.id, left(v_name, 120), lower(v_email), v_mobile, 'student', 'active')
  on conflict (id) do update
    set full_name = excluded.full_name,
        email = excluded.email,
        mobile_number = coalesce(excluded.mobile_number, public.student_profiles.mobile_number),
        updated_at = now();

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_quizsthal on auth.users;
create trigger on_auth_user_created_quizsthal
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

revoke all on function public.handle_new_auth_user() from public, anon, authenticated;
revoke all on function public.is_quizsthal_admin(uuid) from public, anon;
grant execute on function public.is_quizsthal_admin(uuid) to authenticated, service_role;
revoke all on function public.get_student_account_status(uuid) from public, anon;
grant execute on function public.get_student_account_status(uuid) to authenticated, service_role;

alter table public.student_profiles enable row level security;
revoke all on public.student_profiles from anon, authenticated;
grant select, insert, update on public.student_profiles to authenticated;
grant select, insert, update, delete on public.student_profiles to service_role;

drop policy if exists "Students read own profile" on public.student_profiles;
create policy "Students read own profile"
  on public.student_profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_quizsthal_admin((select auth.uid())));

drop policy if exists "Students insert own profile" on public.student_profiles;
create policy "Students insert own profile"
  on public.student_profiles for insert to authenticated
  with check (id = (select auth.uid()) and role = 'student' and account_status = 'active');

drop policy if exists "Students update own profile" on public.student_profiles;
create policy "Students update own profile"
  on public.student_profiles for update to authenticated
  using (id = (select auth.uid()) or public.is_quizsthal_admin((select auth.uid())))
  with check (
    public.is_quizsthal_admin((select auth.uid()))
    or (id = (select auth.uid()) and role = 'student' and account_status = coalesce(public.get_student_account_status((select auth.uid())), 'active'))
  );

-- Quiz Attempts
create table if not exists public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  quiz_id text,
  student_name text not null check (char_length(student_name) between 1 and 120),
  mobile_number text not null check (mobile_number ~ '^[0-9]{10}$'),
  course_id text not null,
  score integer not null check (score >= 0),
  total integer not null check (total > 0 and score <= total),
  percentage numeric(5,2) not null check (percentage >= 0 and percentage <= 100),
  passed boolean not null,
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  server_verified boolean not null default false,
  submitted_at timestamptz not null default now(),
  answer_review jsonb not null default '[]'::jsonb
);

alter table public.quiz_attempts drop constraint if exists quiz_attempts_course_id_check;
alter table public.quiz_attempts
  add column if not exists duration_seconds integer not null default 0,
  add column if not exists user_id uuid references auth.users(id) on delete set null,
  add column if not exists quiz_id text,
  add column if not exists server_verified boolean not null default false;

create index if not exists quiz_attempts_submitted_at_idx on public.quiz_attempts (submitted_at desc);
create index if not exists quiz_attempts_course_idx on public.quiz_attempts (course_id);
create index if not exists quiz_attempts_mobile_idx on public.quiz_attempts (mobile_number, submitted_at desc);
create index if not exists quiz_attempts_user_id_idx on public.quiz_attempts (user_id, submitted_at desc);

alter table public.quiz_attempts enable row level security;
revoke all on public.quiz_attempts from anon, authenticated;
grant select, delete on public.quiz_attempts to authenticated;
grant select, insert, update, delete on public.quiz_attempts to service_role;

drop policy if exists "Admins can read quiz attempts" on public.quiz_attempts;
drop policy if exists "Students can read own quiz attempts" on public.quiz_attempts;
create policy "Students can read own quiz attempts"
  on public.quiz_attempts for select to authenticated
  using (user_id = (select auth.uid()) or public.is_quizsthal_admin((select auth.uid())));

drop policy if exists "Admins can delete quiz attempts" on public.quiz_attempts;
create policy "Admins can delete quiz attempts"
  on public.quiz_attempts for delete to authenticated
  using (public.is_quizsthal_admin((select auth.uid())));

-- Course Question Banks & Portal Settings
create table if not exists public.course_banks (
  course_id text primary key,
  questions jsonb not null default '[]'::jsonb check (jsonb_typeof(questions) = 'array'),
  active_date text not null default '',
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
alter table public.course_banks drop constraint if exists course_banks_course_id_check;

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
create policy "Public can read course banks" on public.course_banks for select to anon, authenticated using (true);
drop policy if exists "Admins can insert course banks" on public.course_banks;
create policy "Admins can insert course banks" on public.course_banks for insert to authenticated with check (public.is_quizsthal_admin(auth.uid()));
drop policy if exists "Admins can update course banks" on public.course_banks;
create policy "Admins can update course banks" on public.course_banks for update to authenticated using (public.is_quizsthal_admin(auth.uid())) with check (public.is_quizsthal_admin(auth.uid()));
drop policy if exists "Admins can delete course banks" on public.course_banks;
create policy "Admins can delete course banks" on public.course_banks for delete to authenticated using (public.is_quizsthal_admin(auth.uid()));

drop policy if exists "Public can read portal settings" on public.portal_settings;
create policy "Public can read portal settings" on public.portal_settings for select to anon, authenticated using (true);
drop policy if exists "Admins can insert portal settings" on public.portal_settings;
create policy "Admins can insert portal settings" on public.portal_settings for insert to authenticated with check (public.is_quizsthal_admin(auth.uid()));
drop policy if exists "Admins can update portal settings" on public.portal_settings;
create policy "Admins can update portal settings" on public.portal_settings for update to authenticated using (public.is_quizsthal_admin(auth.uid())) with check (public.is_quizsthal_admin(auth.uid()));
drop policy if exists "Admins can delete portal settings" on public.portal_settings;
create policy "Admins can delete portal settings" on public.portal_settings for delete to authenticated using (public.is_quizsthal_admin(auth.uid()));

-- Quizzes, Courses, Enrollments, Lesson Progress & Certificates
create table if not exists public.quizzes (
  id text primary key,
  title text not null,
  title_hi text not null default '',
  category text not null default 'Practice Quiz',
  description text not null default '',
  duration_minutes integer not null default 30 check (duration_minutes between 1 and 180),
  pass_percent integer not null default 40 check (pass_percent between 1 and 100),
  question_limit integer not null default 0 check (question_limit >= 0),
  is_published boolean not null default true,
  is_practice boolean not null default false,
  linked_course_id text,
  questions jsonb not null default '[]'::jsonb check (jsonb_typeof(questions) = 'array'),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

alter table public.quizzes enable row level security;
revoke all on public.quizzes from anon, authenticated;
grant select, insert, update, delete on public.quizzes to authenticated;
grant select, insert, update, delete on public.quizzes to service_role;

drop policy if exists "Admins manage quizzes" on public.quizzes;
create policy "Admins manage quizzes"
  on public.quizzes for all to authenticated
  using (public.is_quizsthal_admin((select auth.uid())))
  with check (public.is_quizsthal_admin((select auth.uid())));

create or replace function public.get_public_quizzes_metadata()
returns table (
  id text, title text, title_hi text, category text, description text,
  duration_minutes integer, pass_percent integer, question_limit integer,
  question_count integer, is_published boolean, is_practice boolean,
  linked_course_id text, updated_at timestamptz
)
language sql stable security definer set search_path = public
as $$
  select
    q.id, q.title, q.title_hi, q.category, q.description,
    q.duration_minutes, q.pass_percent, q.question_limit,
    jsonb_array_length(q.questions) as question_count,
    q.is_published, q.is_practice, q.linked_course_id, q.updated_at
  from public.quizzes q where q.is_published = true;
$$;
grant execute on function public.get_public_quizzes_metadata() to anon, authenticated;

create table if not exists public.courses (
  id text primary key,
  slug text unique not null,
  title text not null,
  subtitle text not null default '',
  category text not null default 'Learning Path',
  total_modules integer not null default 1,
  total_lessons integer not null default 1,
  duration_label text not null default 'Self-paced',
  pass_percent integer not null default 60 check (pass_percent between 1 and 100),
  is_published boolean not null default true,
  sort_order integer not null default 0,
  curriculum jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

alter table public.courses enable row level security;
revoke all on public.courses from anon, authenticated;
grant select on public.courses to anon;
grant select, insert, update, delete on public.courses to authenticated;
grant select, insert, update, delete on public.courses to service_role;

drop policy if exists "Public can read published courses" on public.courses;
create policy "Public can read published courses" on public.courses for select to anon, authenticated using (is_published = true or public.is_quizsthal_admin((select auth.uid())));
drop policy if exists "Admins manage courses" on public.courses;
create policy "Admins manage courses" on public.courses for all to authenticated using (public.is_quizsthal_admin((select auth.uid()))) with check (public.is_quizsthal_admin((select auth.uid())));

create table if not exists public.enrollments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id text not null,
  status text not null default 'in_progress' check (status in ('in_progress', 'completed')),
  enrolled_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (user_id, course_id)
);

alter table public.enrollments enable row level security;
revoke all on public.enrollments from anon, authenticated;
grant select, insert, update on public.enrollments to authenticated;
grant select, insert, update, delete on public.enrollments to service_role;
drop policy if exists "Students manage own enrollments" on public.enrollments;
create policy "Students manage own enrollments" on public.enrollments for all to authenticated using (user_id = (select auth.uid()) or public.is_quizsthal_admin((select auth.uid()))) with check (user_id = (select auth.uid()) or public.is_quizsthal_admin((select auth.uid())));

create table if not exists public.lesson_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id text not null,
  lesson_id text not null,
  day_number integer check (day_number is null or (day_number between 1 and 30)),
  practice_score integer not null default 0,
  practice_total integer not null default 0,
  practical_confirmed boolean not null default false,
  completed boolean not null default false,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (user_id, course_id, lesson_id)
);

alter table public.lesson_progress enable row level security;
revoke all on public.lesson_progress from anon, authenticated;
grant select on public.lesson_progress to authenticated;
grant select, insert, update, delete on public.lesson_progress to service_role;
drop policy if exists "Students read own lesson progress" on public.lesson_progress;
create policy "Students read own lesson progress" on public.lesson_progress for select to authenticated using (user_id = (select auth.uid()) or public.is_quizsthal_admin((select auth.uid())));

create table if not exists public.certificates (
  id uuid primary key default gen_random_uuid(),
  certificate_number text unique not null,
  user_id uuid references auth.users(id) on delete set null,
  student_name text not null check (char_length(student_name) between 2 and 120),
  course_id text not null,
  course_title text not null,
  template_type text not null check (template_type in ('challenge_30', 'computer_basics', 'ms_office', 'course_assessment')),
  duration_label text not null default 'Self-paced',
  score integer not null check (score >= 0),
  total integer not null check (total > 0 and score <= total),
  percentage numeric(5,2) not null check (percentage >= 0 and percentage <= 100),
  grade text not null,
  issued_at timestamptz not null default now(),
  status text not null default 'valid' check (status in ('valid', 'revoked')),
  revoked_reason text,
  revoked_at timestamptz,
  revoked_by uuid references auth.users(id) on delete set null
);

alter table public.certificates enable row level security;
revoke all on public.certificates from anon, authenticated;
grant select, update on public.certificates to authenticated;
grant select, insert, update, delete on public.certificates to service_role;
drop policy if exists "Students read own certificates and admins read all" on public.certificates;
create policy "Students read own certificates and admins read all" on public.certificates for select to authenticated using (user_id = (select auth.uid()) or public.is_quizsthal_admin((select auth.uid())));
drop policy if exists "Admins can revoke or update certificates" on public.certificates;
create policy "Admins can revoke or update certificates" on public.certificates for update to authenticated using (public.is_quizsthal_admin((select auth.uid()))) with check (public.is_quizsthal_admin((select auth.uid())));

create or replace function public.verify_certificate_public(cert_no text)
returns table (
  certificate_number text, student_name text, course_title text,
  template_type text, duration_label text, score integer, total integer,
  percentage numeric, grade text, issued_at timestamptz, status text, revoked_reason text
)
language sql stable security definer set search_path = public
as $$
  select
    c.certificate_number, c.student_name, c.course_title, c.template_type,
    c.duration_label, c.score, c.total, c.percentage, c.grade, c.issued_at, c.status,
    case when c.status = 'revoked' then c.revoked_reason else null end as revoked_reason
  from public.certificates c
  where upper(c.certificate_number) = upper(trim(coalesce(cert_no, '')))
  limit 1;
$$;
grant execute on function public.verify_certificate_public(text) to anon, authenticated;

create or replace function public.next_certificate_number()
returns text
language plpgsql security definer set search_path = public
as $$
declare seq_val bigint;
begin
  seq_val := nextval('public.certificate_serial_seq');
  return 'QS-' || to_char(now(), 'YYYY') || '-' || lpad(seq_val::text, 6, '0');
end;
$$;

revoke all on function public.next_certificate_number() from public, anon, authenticated;
grant execute on function public.next_certificate_number() to service_role;
