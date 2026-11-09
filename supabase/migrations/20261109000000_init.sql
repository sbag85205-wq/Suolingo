-- =====================================================================
-- 수오링고 (Our Day) — initial schema
--
-- Model
--   couples         exactly one row (singleton)          → "우리"
--   profiles        max two rows (slot 1 | 2)            → each person
--   couple_members  auth user (anonymous session) → profile link.
--                   One profile may have several devices; a device
--                   belongs to at most one profile.
--   goals           per-profile goals (MVP: one each, ready for more)
--   daily_messages  one "오늘의 한마디" per couple per KST date
--   daily_checks    one row per goal per KST date
--
-- Private (schema `private`, never exposed to the browser)
--   recovery_codes  sha256 of each profile's recovery code
--   auth_attempts   rate limiting / lockout log for the gate function
--
-- The anniversary answer is NOT stored here. It lives only in the Edge
-- Function secret COUPLE_ANNIVERSARY.
-- =====================================================================

create extension if not exists pgcrypto;

create schema if not exists private;
revoke all on schema private from public;

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------

-- Today's date in Korea. Every "today" rule on the server uses this, so a
-- wrong phone clock cannot write into another day.
create or replace function public.kst_today()
returns date
language sql
stable
set search_path = ''
as $$ select (now() at time zone 'Asia/Seoul')::date $$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------

create table public.couples (
  id         uuid primary key default gen_random_uuid(),
  singleton  boolean not null default true unique check (singleton),  -- only one couple can ever exist
  created_at timestamptz not null default now()
);

create table public.profiles (
  id         uuid primary key default gen_random_uuid(),
  couple_id  uuid not null references public.couples (id) on delete cascade,
  slot       smallint not null check (slot in (1, 2)),                  -- max two people
  nickname   text not null check (char_length(btrim(nickname)) between 1 and 12),
  avatar_id  text not null check (avatar_id in ('green', 'pink', 'sky', 'yellow', 'lavender', 'lime')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (couple_id, slot)
);

create table public.couple_members (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index couple_members_profile_idx on public.couple_members (profile_id);

create table public.goals (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.profiles (id) on delete cascade,
  title      text not null check (char_length(btrim(title)) between 1 and 30),
  active     boolean not null default true,
  sort_order smallint not null default 0,
  created_at timestamptz not null default now()
);
create index goals_owner_idx on public.goals (owner_id);

create table public.daily_messages (
  id         uuid primary key default gen_random_uuid(),
  couple_id  uuid not null references public.couples (id) on delete cascade,
  date       date not null default public.kst_today(),
  author_id  uuid not null references public.profiles (id) on delete cascade,
  content    text not null check (char_length(btrim(content)) between 1 and 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (couple_id, date)                                              -- one 한마디 per day
);

create table public.daily_checks (
  id         uuid primary key default gen_random_uuid(),
  goal_id    uuid not null references public.goals (id) on delete cascade,
  owner_id   uuid not null references public.profiles (id) on delete cascade,
  date       date not null default public.kst_today(),
  completed  boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (goal_id, date)                                                -- no duplicate check rows
);
create index daily_checks_date_idx on public.daily_checks (date);

create table private.recovery_codes (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  code_hash  text not null unique,
  created_at timestamptz not null default now()
);

create table private.auth_attempts (
  id         bigint generated always as identity primary key,
  kind       text not null check (kind in ('join', 'recover')),
  ip_hash    text not null,
  user_id    uuid,
  success    boolean not null default false,
  created_at timestamptz not null default now()
);
create index auth_attempts_recent_idx on private.auth_attempts (kind, created_at);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger daily_messages_updated_at before update on public.daily_messages
  for each row execute function public.set_updated_at();
create trigger daily_checks_updated_at before update on public.daily_checks
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Who am I? (security definer so policies can call them without recursion)
-- ---------------------------------------------------------------------

create or replace function public.my_profile_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$ select profile_id from public.couple_members where user_id = auth.uid() $$;

create or replace function public.my_couple_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.couple_id
  from public.couple_members m
  join public.profiles p on p.id = m.profile_id
  where m.user_id = auth.uid()
$$;

create or replace function public.is_couple_profile(p_profile uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = p_profile and couple_id = public.my_couple_id()
  )
$$;

-- ---------------------------------------------------------------------
-- Privileges: start from nothing, then grant exactly what the app needs.
-- (Anonymous-auth sessions use the `authenticated` role. `anon` = no session.)
-- ---------------------------------------------------------------------

revoke all on all tables in schema public from anon, authenticated;
revoke all on all tables in schema private from anon, authenticated;

grant usage on schema public to authenticated;

grant select on public.couples, public.profiles, public.couple_members,
                public.goals, public.daily_messages, public.daily_checks to authenticated;
grant update (nickname, avatar_id) on public.profiles to authenticated;
grant update (title) on public.goals to authenticated;
grant insert (couple_id, author_id, content) on public.daily_messages to authenticated;
grant update (content) on public.daily_messages to authenticated;
grant insert (goal_id, owner_id, completed) on public.daily_checks to authenticated;
grant update (completed) on public.daily_checks to authenticated;

grant execute on function public.kst_today(), public.my_profile_id(), public.my_couple_id(),
                          public.is_couple_profile(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Row Level Security
-- A session that has not passed the gate has no couple_members row, so
-- my_profile_id() / my_couple_id() are null and every policy below is false.
-- ---------------------------------------------------------------------

alter table public.couples        enable row level security;
alter table public.profiles       enable row level security;
alter table public.couple_members enable row level security;
alter table public.goals          enable row level security;
alter table public.daily_messages enable row level security;
alter table public.daily_checks   enable row level security;
alter table private.recovery_codes enable row level security;  -- no policies: service role only
alter table private.auth_attempts  enable row level security;  -- no policies: service role only

create policy "couple: read own" on public.couples
  for select to authenticated using (id = public.my_couple_id());

create policy "profiles: read both" on public.profiles
  for select to authenticated using (couple_id = public.my_couple_id());
create policy "profiles: edit only mine" on public.profiles
  for update to authenticated
  using (id = public.my_profile_id())
  with check (id = public.my_profile_id());

create policy "members: read my own link" on public.couple_members
  for select to authenticated using (user_id = auth.uid());

create policy "goals: read both" on public.goals
  for select to authenticated using (public.is_couple_profile(owner_id));
create policy "goals: edit only mine" on public.goals
  for update to authenticated
  using (owner_id = public.my_profile_id())
  with check (owner_id = public.my_profile_id());

create policy "messages: read both" on public.daily_messages
  for select to authenticated using (couple_id = public.my_couple_id());
create policy "messages: write today as myself" on public.daily_messages
  for insert to authenticated
  with check (
    author_id = public.my_profile_id()
    and couple_id = public.my_couple_id()
    and date = public.kst_today()
  );
create policy "messages: edit my message, today only" on public.daily_messages
  for update to authenticated
  using (author_id = public.my_profile_id() and date = public.kst_today())
  with check (author_id = public.my_profile_id() and date = public.kst_today());

create policy "checks: read both" on public.daily_checks
  for select to authenticated using (public.is_couple_profile(owner_id));
create policy "checks: check my goal, today only" on public.daily_checks
  for insert to authenticated
  with check (
    owner_id = public.my_profile_id()
    and date = public.kst_today()
    and exists (select 1 from public.goals g
                where g.id = goal_id and g.owner_id = public.my_profile_id() and g.active)
  );
create policy "checks: toggle my check, today only" on public.daily_checks
  for update to authenticated
  using (owner_id = public.my_profile_id() and date = public.kst_today())
  with check (owner_id = public.my_profile_id() and date = public.kst_today());

-- ---------------------------------------------------------------------
-- App RPCs (run as the caller → RLS above still applies)
-- ---------------------------------------------------------------------

-- Write or edit today's 한마디. The unique (couple_id, date) constraint
-- makes simultaneous first writes safe: one wins, the other gets 'taken'.
create or replace function public.post_message(p_content text)
returns public.daily_messages
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_row public.daily_messages;
begin
  if public.my_profile_id() is null then
    raise exception 'not_member' using errcode = '42501';
  end if;

  insert into public.daily_messages (couple_id, author_id, content)
  values (public.my_couple_id(), public.my_profile_id(), btrim(p_content))
  on conflict (couple_id, date) do update
    set content = excluded.content
    where public.daily_messages.author_id = public.my_profile_id()
  returning * into v_row;

  if v_row.id is null then
    raise exception 'taken' using errcode = 'P0001',
      hint = 'Today''s message was already written by the other person.';
  end if;
  return v_row;
end $$;

-- Set today's completion for one of my goals (idempotent).
create or replace function public.set_check(p_goal_id uuid, p_completed boolean)
returns public.daily_checks
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_row public.daily_checks;
begin
  insert into public.daily_checks (goal_id, owner_id, completed)
  values (p_goal_id, public.my_profile_id(), p_completed)
  on conflict (goal_id, date) do update set completed = excluded.completed
  returning * into v_row;
  return v_row;
end $$;

-- How many devices are linked to my profile.
create or replace function public.my_device_count()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int from public.couple_members
  where profile_id = public.my_profile_id()
$$;

-- Unlink every other device from my profile (e.g. after recovering on a new phone).
create or replace function public.forget_other_devices()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  if public.my_profile_id() is null then
    raise exception 'not_member' using errcode = '42501';
  end if;
  delete from public.couple_members
  where profile_id = public.my_profile_id() and user_id <> auth.uid();
  get diagnostics n = row_count;
  return n;
end $$;

grant execute on function public.post_message(text), public.set_check(uuid, boolean),
                          public.my_device_count(), public.forget_other_devices() to authenticated;

-- ---------------------------------------------------------------------
-- Gate RPCs — called ONLY by the `gate` Edge Function with the service role.
-- ---------------------------------------------------------------------

-- Open an attempt. Counts it as a failure up front, so a burst of parallel
-- requests cannot slip past the limit; gate_finish_attempt flips it to success.
--   per IP:     5 failures / 1 h
--   per user:   5 failures / 1 h
--   everyone:  20 failures / 24 h per kind  (stops IP-rotating brute force;
--              unlock early with: delete from private.auth_attempts;)
create or replace function public.gate_begin_attempt(p_kind text, p_ip_hash text, p_user uuid)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id bigint;
begin
  perform pg_advisory_xact_lock(hashtext('gate:' || p_kind));

  if (select count(*) from private.auth_attempts
      where kind = p_kind and not success and ip_hash = p_ip_hash
        and created_at > now() - interval '1 hour') >= 5
  or (select count(*) from private.auth_attempts
      where kind = p_kind and not success and user_id = p_user
        and created_at > now() - interval '1 hour') >= 5
  or (select count(*) from private.auth_attempts
      where kind = p_kind and not success
        and created_at > now() - interval '24 hours') >= 20
  then
    raise exception 'locked' using errcode = 'P0001';
  end if;

  insert into private.auth_attempts (kind, ip_hash, user_id)
  values (p_kind, p_ip_hash, p_user)
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.gate_finish_attempt(p_attempt bigint)
returns void
language sql
security definer
set search_path = ''
as $$ update private.auth_attempts set success = true where id = p_attempt $$;

create or replace function public.gate_status(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'member', exists (select 1 from public.couple_members where user_id = p_user),
    'profiles', (select count(*) from public.profiles)
  )
$$;

-- Create the next free profile (slot 1, then 2) and link this session to it.
create or replace function public.gate_join(
  p_user uuid, p_nickname text, p_avatar text, p_code_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_couple  uuid;
  v_profile uuid;
  v_slot    smallint;
begin
  if exists (select 1 from public.couple_members where user_id = p_user) then
    raise exception 'already_member' using errcode = 'P0001';
  end if;

  insert into public.couples default values on conflict (singleton) do nothing;
  select id into v_couple from public.couples for update;   -- serialises concurrent joins

  select s into v_slot
  from (values (1::smallint), (2::smallint)) as t (s)
  where not exists (select 1 from public.profiles where couple_id = v_couple and slot = t.s)
  order by s
  limit 1;

  if v_slot is null then
    raise exception 'couple_full' using errcode = 'P0001';
  end if;

  insert into public.profiles (couple_id, slot, nickname, avatar_id)
  values (v_couple, v_slot, btrim(p_nickname), p_avatar)
  returning id into v_profile;

  insert into public.couple_members (user_id, profile_id) values (p_user, v_profile);

  insert into public.goals (owner_id, title)
  values (v_profile, case v_slot when 1 then '운동하기' else '책 읽기' end);

  insert into private.recovery_codes (profile_id, code_hash) values (v_profile, p_code_hash);

  return jsonb_build_object('profile_id', v_profile, 'slot', v_slot);
end $$;

-- Link a new session to the profile that owns this recovery code, then
-- rotate the code (each code works once).
create or replace function public.gate_recover(p_user uuid, p_code_hash text, p_new_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile uuid;
  v_current uuid;
begin
  select profile_id into v_profile
  from private.recovery_codes where code_hash = p_code_hash
  for update;

  if v_profile is null then
    raise exception 'invalid_code' using errcode = 'P0001';
  end if;

  select profile_id into v_current from public.couple_members where user_id = p_user;
  if v_current is not null and v_current <> v_profile then
    raise exception 'already_member' using errcode = 'P0001';
  end if;

  insert into public.couple_members (user_id, profile_id)
  values (p_user, v_profile)
  on conflict (user_id) do nothing;

  update private.recovery_codes
  set code_hash = p_new_hash, created_at = now()
  where profile_id = v_profile;

  return jsonb_build_object('profile_id', v_profile);
end $$;

-- Issue a fresh recovery code for the caller's profile (old one stops working).
create or replace function public.gate_rotate(p_user uuid, p_new_hash text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile uuid;
begin
  select profile_id into v_profile from public.couple_members where user_id = p_user;
  if v_profile is null then
    raise exception 'not_member' using errcode = 'P0001';
  end if;
  update private.recovery_codes set code_hash = p_new_hash, created_at = now()
  where profile_id = v_profile;
end $$;

revoke all on function public.gate_begin_attempt(text, text, uuid), public.gate_finish_attempt(bigint),
                       public.gate_status(uuid), public.gate_join(uuid, text, text, text),
                       public.gate_recover(uuid, text, text), public.gate_rotate(uuid, text)
  from public, anon, authenticated;
grant execute on function public.gate_begin_attempt(text, text, uuid), public.gate_finish_attempt(bigint),
                          public.gate_status(uuid), public.gate_join(uuid, text, text, text),
                          public.gate_recover(uuid, text, text), public.gate_rotate(uuid, text)
  to service_role;

-- No function in this schema is callable without a session.
revoke execute on all functions in schema public from public, anon;

-- ---------------------------------------------------------------------
-- Realtime (postgres_changes respects the SELECT policies above)
-- ---------------------------------------------------------------------

alter publication supabase_realtime
  add table public.profiles, public.goals, public.daily_messages, public.daily_checks;
