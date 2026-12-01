-- Notes table + Row Level Security policies.
-- Run this in the Supabase Dashboard → SQL Editor.
-- Safe to re-run: it creates what's missing, re-applies the grant, and
-- recreates the four policies below. It never deletes notes.

create table if not exists public.notes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid()
              references auth.users (id) on delete cascade,
  title       text not null default '',
  content     text not null default '',
  created_at  timestamptz not null default now()
);

create index if not exists notes_user_id_idx on public.notes (user_id);

-- Input limits, enforced by the database itself. The app validates the same
-- rules with Zod in its Server Actions (lib/validation.ts), but the publishable
-- key lets anyone call Supabase directly, so the database is the layer that
-- can't be bypassed. NOT VALID: applies to every new insert/update without
-- re-checking rows that already exist, so this script never fails on old data.
alter table public.notes drop constraint if exists notes_title_length;
alter table public.notes add constraint notes_title_length
  check (char_length(title) <= 200) not valid;

alter table public.notes drop constraint if exists notes_content_length;
alter table public.notes add constraint notes_content_length
  check (char_length(content) <= 20000) not valid;

alter table public.notes drop constraint if exists notes_not_empty;
alter table public.notes add constraint notes_not_empty
  check (btrim(title) <> '' or btrim(content) <> '') not valid;

-- Weather stamp: the weather in WEATHER_CITY when the note was created, set
-- once by createNoteAction from the cached lookup. All null when the lookup
-- failed. Only a city name is stored, never coordinates.
alter table public.notes add column if not exists weather_temp_f    integer;
alter table public.notes add column if not exists weather_temp_c    integer;
alter table public.notes add column if not exists weather_condition text;
alter table public.notes add column if not exists weather_city      text;

alter table public.notes drop constraint if exists notes_weather_temps;
alter table public.notes add constraint notes_weather_temps
  check (weather_temp_f between -100 and 150 and weather_temp_c between -75 and 70) not valid;

alter table public.notes drop constraint if exists notes_weather_text;
alter table public.notes add constraint notes_weather_text
  check (char_length(weather_condition) <= 100 and char_length(weather_city) <= 100) not valid;

-- Recycle bin: null = active note; set = in "Recently deleted" since then.
-- RLS below doesn't look at this column, so binned notes stay owner-only.
-- The pg_cron job at the end of this file permanently deletes notes that
-- have been in the bin for more than 7 days.
alter table public.notes add column if not exists deleted_at timestamptz;

create index if not exists notes_user_deleted_idx on public.notes (user_id, deleted_at);

-- The database, not the client, decides when a note was binned: new notes
-- can't start out binned, binning stamps now(), and an already-binned note
-- keeps its original time (so the 7-day clock can't be reset or backdated
-- through direct API calls).
create or replace function public.notes_set_deleted_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.deleted_at := null;
  elsif new.deleted_at is not null then
    new.deleted_at := coalesce(old.deleted_at, now());
  end if;
  return new;
end;
$$;

drop trigger if exists notes_set_deleted_at on public.notes;
create trigger notes_set_deleted_at
  before insert or update of deleted_at on public.notes
  for each row execute function public.notes_set_deleted_at();

-- Let logged-in users touch the table at all; RLS below still limits them
-- to their own rows. Logged-out (anon) users get no grant and no access.
--
-- UPDATE is granted per column: only the note text and the recycle-bin flag
-- can change after insert. user_id, created_at, and the weather stamp are
-- fixed once written, even for direct API calls with the publishable key.
-- The table-level revoke first removes any older full-table UPDATE grant
-- (it would override the column list).
grant select, insert, delete on public.notes to authenticated;
revoke update on public.notes from authenticated;
grant update (title, content, deleted_at) on public.notes to authenticated;

-- Turn on RLS: with no matching policy, every request is denied.
alter table public.notes enable row level security;

-- Only logged-in users, and only for rows they own.
-- Anonymous (logged-out) requests match no policy, so they see nothing.
drop policy if exists "Users can view their own notes" on public.notes;
create policy "Users can view their own notes"
  on public.notes for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create their own notes" on public.notes;
create policy "Users can create their own notes"
  on public.notes for insert to authenticated
  with check ((select auth.uid()) = user_id);

-- `with check` stops a user from reassigning a note to someone else.
drop policy if exists "Users can update their own notes" on public.notes;
create policy "Users can update their own notes"
  on public.notes for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own notes" on public.notes;
create policy "Users can delete their own notes"
  on public.notes for delete to authenticated
  using ((select auth.uid()) = user_id);


-- ---------------------------------------------------------------------------
-- Weather cache: one row per city, refreshed by the server at most hourly.
-- Server-only. The Next.js server reads/writes it with the secret key
-- (service_role). Browsers, logged in or not, can't read or write it.
-- ---------------------------------------------------------------------------

create table if not exists public.weather_cache (
  city        text primary key,          -- normalized: lower(trim(city))
  location    text not null,             -- name WeatherAPI returned, e.g. "Dickson"
  temp_c      integer not null,
  temp_f      integer not null,
  condition   text not null,
  icon_url    text not null,
  fetched_at  timestamptz not null default now()
);

-- Remove any default access for the public roles...
revoke all on public.weather_cache from anon, authenticated;
-- ...and explicitly grant the server role what it needs (no delete needed).
grant select, insert, update on public.weather_cache to service_role;

-- Second lock: RLS on with no policies, so anon/authenticated get nothing even
-- if someone grants them access later. service_role bypasses RLS.
alter table public.weather_cache enable row level security;


-- ---------------------------------------------------------------------------
-- Recycle bin purge: every hour, permanently delete notes that have been in
-- "Recently deleted" for more than 7 days. Runs inside the database, so it
-- doesn't depend on app traffic, a deployment, or a secret. The app also
-- hides anything older than 7 days, so a late run is never visible.
--
-- Needs the pg_cron extension. If `create extension` fails with a permission
-- error, turn it on in Dashboard -> Database -> Extensions -> pg_cron instead,
-- then re-run this file. Scheduling under the same name replaces the job, so
-- re-running is safe. Check it with: select * from cron.job;
-- ---------------------------------------------------------------------------

create extension if not exists pg_cron;

select cron.schedule(
  'purge-deleted-notes',
  '0 * * * *',
  $$delete from public.notes where deleted_at < now() - interval '7 days'$$
);

-- Make the API see new columns right away.
notify pgrst, 'reload schema';
