-- Migration 004: Dynamic Course CMS Metadata & YouTube Video Lesson Integration (Idempotent & Non-Destructive)
-- Preserves all existing student_profiles, admin_users, quiz_attempts, quizzes, course_banks,
-- portal_settings, courses, enrollments, lesson_progress, and certificates.

-- 1. Clean up any legacy centerName in portal_settings while preserving existing keys
update public.portal_settings
set settings = jsonb_set(
      jsonb_set(settings, '{centerName}', '"QuizSthal"'::jsonb, true),
      '{brandName}', '"QuizSthal"'::jsonb, true
    ),
    updated_at = now()
where id = 'default'
  and coalesce(settings->>'centerName', '') ilike '%rmbjs%';

-- 2. Extend public.courses with dynamic final quiz, certificate template, badge, and video count metadata
alter table public.courses
  add column if not exists final_quiz_id text,
  add column if not exists template_type text not null default 'course_assessment',
  add column if not exists badge_label text not null default 'Structured Course',
  add column if not exists description_hi text not null default '',
  add column if not exists video_count integer not null default 0 check (video_count >= 0);

update public.courses
set final_quiz_id = coalesce(final_quiz_id, case id
      when 'computer-basics' then 'cb-final'
      when '30-days-challenge' then 'challenge-30-final'
      when 'ms-office' then 'ms-office-final'
      else null
    end),
    template_type = case
      when id = 'computer-basics' then 'computer_basics'
      when id = '30-days-challenge' then 'challenge_30'
      when id = 'ms-office' then 'ms_office'
      else coalesce(nullif(template_type, ''), 'course_assessment')
    end,
    badge_label = case
      when id = 'computer-basics' then '7-Module Foundation'
      when id = '30-days-challenge' then 'Flagship • Days 1–30'
      when id = 'ms-office' then 'Word • Excel • PowerPoint'
      when id = 'other-courses' then 'Skill & Vocational Tracks'
      else badge_label
    end
where id in ('computer-basics', '30-days-challenge', 'ms-office', 'other-courses');

-- 3. Allow independent courses (Word, Excel, PowerPoint, Outlook, Access, HTML, etc.) to define custom template_type
alter table public.certificates drop constraint if exists certificates_template_type_check;
alter table public.certificates
  add constraint certificates_template_type_check
  check (char_length(template_type) between 2 and 64 and template_type ~ '^[a-z0-9_]+$');

-- 4. Store YouTube video metadata ONLY (no video binaries uploaded or duplicated)
create table if not exists public.course_videos (
  id uuid primary key default gen_random_uuid(),
  course_id text not null references public.courses(id) on delete cascade,
  module_id text not null,
  lesson_id text not null,
  youtube_url text not null default '',
  youtube_video_id text not null check (youtube_video_id ~ '^[A-Za-z0-9_-]{11}$'),
  video_title text not null check (char_length(video_title) between 1 and 200),
  thumbnail_url text not null default '',
  duration_label text not null default '10 Minutes',
  description text not null default '',
  display_order integer not null default 1 check (display_order >= 0),
  is_published boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null,
  unique (course_id, lesson_id)
);

create index if not exists course_videos_course_pub_order_idx
  on public.course_videos (course_id, is_published, display_order);

alter table public.course_videos enable row level security;
revoke all on public.course_videos from anon, authenticated;
grant select on public.course_videos to anon;
grant select, insert, update, delete on public.course_videos to authenticated;
grant select, insert, update, delete on public.course_videos to service_role;

drop policy if exists "Public reads published course videos" on public.course_videos;
create policy "Public reads published course videos"
  on public.course_videos for select to anon, authenticated
  using (
    (is_published = true and exists (
      select 1 from public.courses c
      where c.id = course_id and c.is_published = true
    ))
    or public.is_quizsthal_admin((select auth.uid()))
  );

drop policy if exists "Admins manage course videos" on public.course_videos;
create policy "Admins manage course videos"
  on public.course_videos for all to authenticated
  using (public.is_quizsthal_admin((select auth.uid())))
  with check (public.is_quizsthal_admin((select auth.uid())));
