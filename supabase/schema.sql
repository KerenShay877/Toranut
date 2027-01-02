-- Toranut — shared server schema for Supabase (PostgreSQL).
--
-- Run this in the Supabase SQL editor (Dashboard -> SQL Editor -> New query).
-- It is safe to run again at any time: it creates missing objects, resets every
-- policy on the app's tables (so a leftover policy can never block a soldier's
-- save) and re-creates the correct ones. Nothing here contains a password:
-- logins are handled by Supabase Auth, which stores salted hashes and never
-- exposes them to the browser.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Profiles: one row per login, linked to auth.users.
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'soldier' check (role in ('admin', 'soldier')),
  -- Roster ids look like `soldier_<uuid>`, so text — not the uuid type.
  soldier_id text,
  personal_number text,
  created_at timestamptz not null default now()
);

-- Older runs created these as uuid; roster ids never were valid uuids.
alter table public.profiles alter column soldier_id type text using soldier_id::text;

-- Reset every policy on the table before the correct ones below are created.
-- An older (or hand-written) policy with a different name would otherwise stay
-- in place and block writes without any visible reason.
do $$
declare
  existing record;
begin
  for existing in
    select policyname from pg_policies
    where schemaname = 'public' and tablename = 'profiles'
  loop
    execute format('drop policy %I on public.profiles', existing.policyname);
  end loop;
end $$;

alter table public.profiles enable row level security;

-- SECURITY DEFINER runs as the table owner, so the policy check inside does not
-- recurse into the profiles policies.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where user_id = auth.uid()
      and role = 'admin'
  );
$$;

drop policy if exists "profiles read own or admin" on public.profiles;
create policy "profiles read own or admin" on public.profiles
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- ---------------------------------------------------------------------------
-- 2. The shared document: roster, duty types, requirements, schedules.
--    The admin is the only writer. Everyone signed in can read it.
-- ---------------------------------------------------------------------------
create table if not exists public.app_state (
  id text primary key default 'main',
  data jsonb not null,
  updated_at timestamptz not null default now()
);

do $$
declare
  existing record;
begin
  for existing in
    select policyname from pg_policies
    where schemaname = 'public' and tablename = 'app_state'
  loop
    execute format('drop policy %I on public.app_state', existing.policyname);
  end loop;
end $$;

alter table public.app_state enable row level security;

drop policy if exists "state read for signed in" on public.app_state;
create policy "state read for signed in" on public.app_state
  for select to authenticated
  using (true);

drop policy if exists "state insert by admin" on public.app_state;
create policy "state insert by admin" on public.app_state
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "state update by admin" on public.app_state;
create policy "state update by admin" on public.app_state
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- 3. Soldier submissions: each soldier writes only his own row.
--    The admin reads all rows and merges them into the shared document.
-- ---------------------------------------------------------------------------
create table if not exists public.soldier_submissions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  soldier_id text not null,
  constraints jsonb not null default '[]'::jsonb,
  exemption_request jsonb not null default '{}'::jsonb,
  service_request jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.soldier_submissions alter column soldier_id type text using soldier_id::text;

-- This is the table soldiers write from האזור שלי. A leftover policy (for
-- example one that compared `soldier_id` to `auth.uid()`, back when roster ids
-- were uuids) makes every save fail with
-- `new row violates row-level security policy`. Clear them all, then create the
-- three policies this table needs.
do $$
declare
  existing record;
begin
  for existing in
    select policyname from pg_policies
    where schemaname = 'public' and tablename = 'soldier_submissions'
  loop
    execute format('drop policy %I on public.soldier_submissions', existing.policyname);
  end loop;
end $$;

alter table public.soldier_submissions enable row level security;

drop policy if exists "submissions read own or admin" on public.soldier_submissions;
create policy "submissions read own or admin" on public.soldier_submissions
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "submissions insert own" on public.soldier_submissions;
create policy "submissions insert own" on public.soldier_submissions
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "submissions update own" on public.soldier_submissions;
create policy "submissions update own" on public.soldier_submissions
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- 4. Every new login automatically gets a profile row.
--    The role defaults to 'soldier'; the admin is promoted once (see the docs).
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (user_id, role, personal_number)
  values (
    new.id,
    'soldier',
    -- The admin username is `s` + digits; the profile keeps the digits only.
    nullif(
      regexp_replace(
        coalesce(new.raw_user_meta_data ->> 'personal_number', split_part(new.email, '@', 1)),
        '^s',
        ''
      ),
      ''
    )
  )
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- 5. Documents bucket (private). Files live under <user_id>/<file>.
--    A soldier touches only his own folder; the admin reads everything.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('soldier-documents', 'soldier-documents', false)
on conflict (id) do nothing;

drop policy if exists "documents read own or admin" on storage.objects;
create policy "documents read own or admin" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'soldier-documents'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  );

drop policy if exists "documents insert own" on storage.objects;
create policy "documents insert own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'soldier-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "documents delete own or admin" on storage.objects;
create policy "documents delete own or admin" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'soldier-documents'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  );

-- ---------------------------------------------------------------------------
-- 6. Grants and the initial (empty) shared document.
--    Anonymous visitors cannot read app_state directly; they only get the
--    sanitized read-only board through public.guest_state() (section 7).
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.app_state to authenticated;
grant select, insert, update, delete on public.soldier_submissions to authenticated;

-- The secret key (used only by the Edge Function, never by the browser) is
-- checked at the table level too: it bypasses RLS but still needs privileges.
grant all on public.profiles to service_role;
grant all on public.app_state to service_role;
grant all on public.soldier_submissions to service_role;

insert into public.app_state (id, data)
values ('main', '{}'::jsonb)
on conflict (id) do nothing;

-- Logins that were created before this file ran have no profile row yet.
-- The trigger only covers new sign-ups, so backfill the existing ones. Roles
-- are left alone: an existing admin stays an admin.
insert into public.profiles (user_id, role, personal_number)
select
  u.id,
  'soldier',
  nullif(regexp_replace(split_part(u.email, '@', 1), '^s', ''), '')
from auth.users u
on conflict (user_id) do nothing;

-- Older profiles may still carry the `s` prefix; normalize them once.
update public.profiles
set personal_number = regexp_replace(personal_number, '^s', '')
where personal_number like 's%';

-- After the first admin login exists, promote it once:
--   update public.profiles set role = 'admin' where personal_number = '<your number>';
-- The admin username is `s<number>`; the profile stores the digits only.

-- ---------------------------------------------------------------------------
-- 7. Public guest board: read-only projection of app_state for visitors who
--    are not signed in. It never exposes personal numbers, passwords, soldier
--    requests, documents, constraints, preferences or service conditions.
-- ---------------------------------------------------------------------------
create or replace function public.guest_state()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      select jsonb_build_object(
        'version', coalesce(data->'version', to_jsonb(11)),
        'soldiers', coalesce(
          (
            select jsonb_agg(
              jsonb_build_object(
                'id', soldier.value->'id',
                'fullName', soldier.value->'fullName',
                'isActive', coalesce(soldier.value->'isActive', 'true'::jsonb),
                'points', coalesce(soldier.value->'points', '0'::jsonb),
                'graceUntil', soldier.value->'graceUntil'
              )
            )
            from jsonb_array_elements(coalesce(data->'soldiers', '[]'::jsonb)) as soldier(value)
          ),
          '[]'::jsonb
        ),
        'dutyTypes', coalesce(data->'dutyTypes', '[]'::jsonb),
        'constraints', '[]'::jsonb,
        'requirements', '[]'::jsonb,
        'rangeEvents', '[]'::jsonb,
        -- Admin-only board marks (wasCallUp) never reach anonymous guests.
        'schedules', coalesce(
          (
            select jsonb_object_agg(
              schedule.month_key,
              jsonb_set(
                schedule.value,
                '{assignments}',
                coalesce(
                  (
                    select jsonb_agg(assignment.value - 'wasCallUp')
                    from jsonb_array_elements(
                      coalesce(schedule.value->'assignments', '[]'::jsonb)
                    ) as assignment(value)
                  ),
                  '[]'::jsonb
                )
              )
            )
            from jsonb_each(coalesce(data->'schedules', '{}'::jsonb)) as schedule(month_key, value)
          ),
          '{}'::jsonb
        ),
        'settings', '{}'::jsonb
      )
      from public.app_state
      where id = 'main'
    ),
    '{}'::jsonb
  );
$$;

revoke all on function public.guest_state() from public;
grant execute on function public.guest_state() to anon, authenticated;
