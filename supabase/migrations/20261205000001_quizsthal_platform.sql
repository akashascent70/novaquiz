-- Migration 003: QuizSthal Educational Platform Schema (Idempotent & Non-Destructive)
-- Preserves all existing records in admin_users, quiz_attempts, course_banks, and portal_settings.
-- Adds student_profiles, auto-sync trigger on auth.users, quizzes, quiz_questions, courses,
-- enrollments, lesson_progress, certificates, and zero-PII public verification RPC.

create extension if not exists pgcrypto;

-- 1. Sequence for official QuizSthal certificate numbers (QS-YYYY-NNNNNN)
create sequence if not exists public.certificate_serial_seq start with 101 increment by 1;

-- 2. Student Profiles (fixes missing newly registered students in Admin Panel)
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

create unique index if not exists student_profiles_email_uidx
  on public.student_profiles (lower(email));
create unique index if not exists student_profiles_mobile_uidx
  on public.student_profiles (mobile_number)
  where mobile_number is not null;
create index if not exists student_profiles_created_at_idx
  on public.student_profiles (created_at desc);

-- Helper function to check admin membership safely without policy recursion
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

-- Helper function to check current account_status safely without self-referencing RLS recursion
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

-- Trigger on auth.users to auto-create student_profiles on registration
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
  if char_length(v_name) < 2 then
    v_name := 'Student User';
  end if;
  v_mobile := nullif(regexp_replace(coalesce(new.raw_user_meta_data->>'mobile_number', ''), '\D', '', 'g'), '');
  if v_mobile is not null and v_mobile !~ '^[0-9]{10}$' then
    v_mobile := null;
  end if;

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

-- 3. Extend course_banks & quiz_attempts non-destructively to support additional quizzes & student user_id
alter table public.course_banks drop constraint if exists course_banks_course_id_check;
alter table public.quiz_attempts drop constraint if exists quiz_attempts_course_id_check;
alter table public.quiz_attempts
  add column if not exists user_id uuid references auth.users(id) on delete set null,
  add column if not exists quiz_id text,
  add column if not exists server_verified boolean not null default false;

create index if not exists quiz_attempts_user_id_idx
  on public.quiz_attempts (user_id, submitted_at desc);

drop policy if exists "Admins can read quiz attempts" on public.quiz_attempts;
drop policy if exists "Students can read own quiz attempts" on public.quiz_attempts;
create policy "Students can read own quiz attempts"
  on public.quiz_attempts for select to authenticated
  using (user_id = (select auth.uid()) or public.is_quizsthal_admin((select auth.uid())));

-- 4. Quizzes catalog (supports Student Quiz + Course Final Assessments + Admin CRUD)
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

-- Note: Public quiz papers (without correctIndex) are fetched via Edge Function fetch-quiz-paper
-- or sanitized RPC so correct answers cannot be scraped during active exams.
create or replace function public.get_public_quizzes_metadata()
returns table (
  id text,
  title text,
  title_hi text,
  category text,
  description text,
  duration_minutes integer,
  pass_percent integer,
  question_limit integer,
  question_count integer,
  is_published boolean,
  is_practice boolean,
  linked_course_id text,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    q.id, q.title, q.title_hi, q.category, q.description,
    q.duration_minutes, q.pass_percent, q.question_limit,
    jsonb_array_length(q.questions) as question_count,
    q.is_published, q.is_practice, q.linked_course_id, q.updated_at
  from public.quizzes q
  where q.is_published = true;
$$;

grant execute on function public.get_public_quizzes_metadata() to anon, authenticated;

-- 5. Courses & Learning Paths (supports Admin management + overrides)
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
create policy "Public can read published courses"
  on public.courses for select to anon, authenticated
  using (is_published = true or public.is_quizsthal_admin((select auth.uid())));

drop policy if exists "Admins manage courses" on public.courses;
create policy "Admins manage courses"
  on public.courses for all to authenticated
  using (public.is_quizsthal_admin((select auth.uid())))
  with check (public.is_quizsthal_admin((select auth.uid())));

-- 6. Student Enrollments & Lesson/30-Day Challenge Progress
create table if not exists public.enrollments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id text not null,
  status text not null default 'in_progress' check (status in ('in_progress', 'completed')),
  enrolled_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (user_id, course_id)
);

create index if not exists enrollments_user_idx on public.enrollments (user_id);

alter table public.enrollments enable row level security;
revoke all on public.enrollments from anon, authenticated;
grant select, insert, update on public.enrollments to authenticated;
grant select, insert, update, delete on public.enrollments to service_role;

drop policy if exists "Students manage own enrollments" on public.enrollments;
create policy "Students manage own enrollments"
  on public.enrollments for all to authenticated
  using (user_id = (select auth.uid()) or public.is_quizsthal_admin((select auth.uid())))
  with check (user_id = (select auth.uid()) or public.is_quizsthal_admin((select auth.uid())));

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

create index if not exists lesson_progress_user_course_idx
  on public.lesson_progress (user_id, course_id);

alter table public.lesson_progress enable row level security;
revoke all on public.lesson_progress from anon, authenticated;
grant select on public.lesson_progress to authenticated;
grant select, insert, update, delete on public.lesson_progress to service_role;

-- Note: Direct client INSERT/UPDATE on lesson_progress is blocked by RLS to enforce
-- anti-cheat sequential completion & practice verification via Edge Function complete-lesson.
drop policy if exists "Students read own lesson progress" on public.lesson_progress;
create policy "Students read own lesson progress"
  on public.lesson_progress for select to authenticated
  using (user_id = (select auth.uid()) or public.is_quizsthal_admin((select auth.uid())));

-- 7. Official Certificates & Zero-PII Public Verification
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

create index if not exists certificates_user_idx on public.certificates (user_id, issued_at desc);
create index if not exists certificates_number_idx on public.certificates (upper(certificate_number));

alter table public.certificates enable row level security;
revoke all on public.certificates from anon, authenticated;
grant select, update on public.certificates to authenticated;
grant select, insert, update, delete on public.certificates to service_role;

drop policy if exists "Students read own certificates and admins read all" on public.certificates;
create policy "Students read own certificates and admins read all"
  on public.certificates for select to authenticated
  using (user_id = (select auth.uid()) or public.is_quizsthal_admin((select auth.uid())));

drop policy if exists "Admins can revoke or update certificates" on public.certificates;
create policy "Admins can revoke or update certificates"
  on public.certificates for update to authenticated
  using (public.is_quizsthal_admin((select auth.uid())))
  with check (public.is_quizsthal_admin((select auth.uid())));

-- Public zero-PII verification function (never returns email, mobile, or user_id)
create or replace function public.verify_certificate_public(cert_no text)
returns table (
  certificate_number text,
  student_name text,
  course_title text,
  template_type text,
  duration_label text,
  score integer,
  total integer,
  percentage numeric,
  grade text,
  issued_at timestamptz,
  status text,
  revoked_reason text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    c.certificate_number,
    c.student_name,
    c.course_title,
    c.template_type,
    c.duration_label,
    c.score,
    c.total,
    c.percentage,
    c.grade,
    c.issued_at,
    c.status,
    case when c.status = 'revoked' then c.revoked_reason else null end as revoked_reason
  from public.certificates c
  where upper(c.certificate_number) = upper(trim(coalesce(cert_no, '')))
  limit 1;
$$;

grant execute on function public.verify_certificate_public(text) to anon, authenticated;

-- Helper for generating sequential QS-YYYY-NNNNNN certificate numbers
create or replace function public.next_certificate_number()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  seq_val bigint;
begin
  seq_val := nextval('public.certificate_serial_seq');
  return 'QS-' || to_char(now(), 'YYYY') || '-' || lpad(seq_val::text, 6, '0');
end;
$$;

revoke all on function public.next_certificate_number() from public, anon, authenticated;
grant execute on function public.next_certificate_number() to service_role;

-- Backfill any pre-existing auth.users non-destructively into student_profiles
insert into public.student_profiles (id, full_name, email, mobile_number, role, account_status)
select
  u.id,
  left(coalesce(
    nullif(trim(u.raw_user_meta_data->>'full_name'), ''),
    nullif(trim(u.raw_user_meta_data->>'name'), ''),
    split_part(coalesce(nullif(trim(u.email), ''), u.id::text), '@', 1),
    'QuizSthal User'
  ), 120),
  lower(coalesce(nullif(trim(u.email), ''), u.id::text || '@student.quizsthal.local')),
  case
    when nullif(regexp_replace(coalesce(u.raw_user_meta_data->>'mobile_number', ''), '\D', '', 'g'), '') ~ '^[0-9]{10}$'
      then nullif(regexp_replace(coalesce(u.raw_user_meta_data->>'mobile_number', ''), '\D', '', 'g'), '')
    else null
  end,
  case when exists (select 1 from public.admin_users au where au.user_id = u.id) then 'admin' else 'student' end,
  'active'
from auth.users u
on conflict (id) do nothing;
