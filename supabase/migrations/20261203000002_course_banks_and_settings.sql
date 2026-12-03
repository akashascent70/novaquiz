-- Migration 002: Shared course question banks & portal settings with public read + admin-only writes
-- Rollback plan:
--   1. Drop policies on public.course_banks and public.portal_settings
--   2. Drop table if exists public.portal_settings;
--   3. Drop table if exists public.course_banks;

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
