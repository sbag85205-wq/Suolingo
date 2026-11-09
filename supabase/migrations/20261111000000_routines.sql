-- =====================================================================
-- 루틴 관리: add / rename / archive routines, per-routine 한줄평.
--
-- Data safety
--   * No row is deleted. No existing column is dropped or retyped.
--   * goals          + start_date  (existing rows: the KST day they were created)
--                    + archived_at (set/cleared automatically when active flips)
--   * daily_checks   + goal_title  (name at the time of the record; backfilled
--                                   with the current name)
--   * daily_notes    + goal_id, goal_title. Existing notes are linked to a
--                    routine ONLY when their owner has exactly one routine
--                    (true for every note written before this migration,
--                    because each person had a single goal). Anything else
--                    stays goal_id = NULL ("legacy" note) — never guessed.
--   * The old one-note-per-person rule is replaced by one note per
--     routine per day; legacy notes keep one-per-person-per-day.
--
-- Compatibility: save_note(text) (used by the currently deployed app) keeps
-- working and writes to the caller's first active routine, so nothing breaks
-- between applying this and deploying the new frontend.
-- =====================================================================

-- ------------------------------------------------------------------ goals
alter table public.goals
  add column start_date date,
  add column archived_at timestamptz;

update public.goals
set start_date = (created_at at time zone 'Asia/Seoul')::date
where start_date is null;

update public.goals set archived_at = now() where not active and archived_at is null;

alter table public.goals
  alter column start_date set default public.kst_today(),
  alter column start_date set not null,
  add constraint goals_archived_matches_active
    check ((active and archived_at is null) or (not active and archived_at is not null));

-- no two *active* routines with the same name for one person
create unique index goals_owner_active_title_key
  on public.goals (owner_id, lower(btrim(title))) where active;

-- New routine: next sort position, max 20 per person (row lock on the profile
-- serialises concurrent adds so the cap holds).
create or replace function public.goals_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.profiles where id = new.owner_id for update;
  if (select count(*) from public.goals where owner_id = new.owner_id) >= 20 then
    raise exception 'too_many_routines' using errcode = 'P0001';
  end if;
  new.title := btrim(new.title);
  new.sort_order := coalesce((select max(sort_order) + 1 from public.goals where owner_id = new.owner_id), 0);
  new.start_date := public.kst_today();
  new.active := true;
  new.archived_at := null;
  return new;
end $$;

create trigger goals_before_insert before insert on public.goals
  for each row execute function public.goals_before_insert();

-- Archive / restore keeps archived_at in sync with active.
create or replace function public.goals_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.title := btrim(new.title);
  if new.active is distinct from old.active then
    new.archived_at := case when new.active then null else now() end;
  end if;
  return new;
end $$;

create trigger goals_before_update before update on public.goals
  for each row execute function public.goals_before_update();

grant insert (owner_id, title) on public.goals to authenticated;
grant update (title, active, sort_order) on public.goals to authenticated;

create policy "goals: add mine" on public.goals
  for insert to authenticated
  with check (owner_id = public.my_profile_id());

-- ----------------------------------------------------------- daily_checks
alter table public.daily_checks add column goal_title text;

update public.daily_checks c
set goal_title = g.title
from public.goals g
where g.id = c.goal_id and c.goal_title is null;

-- Snapshot the routine name on every write (today's row follows a same-day rename;
-- past rows keep the name they had).
create or replace function public.snapshot_goal_title()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.goal_id is not null then
    new.goal_title := (select title from public.goals where id = new.goal_id);
  end if;
  return new;
end $$;

create trigger daily_checks_goal_title before insert or update on public.daily_checks
  for each row execute function public.snapshot_goal_title();

-- Renaming a routine relabels TODAY's records (still editable today);
-- earlier days keep the name they had.
create or replace function public.goals_after_rename()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.daily_checks set goal_title = new.title
  where goal_id = new.id and date = public.kst_today();
  update public.daily_notes set goal_title = new.title
  where goal_id = new.id and date = public.kst_today();
  return null;
end $$;

-- ------------------------------------------------------------ daily_notes
alter table public.daily_notes
  add column goal_id uuid references public.goals (id) on delete cascade,
  add column goal_title text;

update public.daily_notes n
set goal_id = g.id, goal_title = g.title
from public.goals g
where n.goal_id is null
  and g.owner_id = n.owner_id
  and (select count(*) from public.goals g2 where g2.owner_id = n.owner_id) = 1;

alter table public.daily_notes drop constraint daily_notes_owner_id_date_key;
alter table public.daily_notes add constraint daily_notes_goal_id_date_key unique (goal_id, date);
create unique index daily_notes_legacy_owner_date_key
  on public.daily_notes (owner_id, date) where goal_id is null;

create trigger daily_notes_goal_title before insert or update on public.daily_notes
  for each row execute function public.snapshot_goal_title();

grant insert (goal_id) on public.daily_notes to authenticated;

drop policy "notes: write mine, today only" on public.daily_notes;
create policy "notes: write mine, today only" on public.daily_notes
  for insert to authenticated
  with check (
    owner_id = public.my_profile_id()
    and date = public.kst_today()
    and exists (select 1 from public.goals g
                where g.id = goal_id and g.owner_id = public.my_profile_id() and g.active)
  );

-- Save (or clear, when empty) today's note for one of my routines.
create or replace function public.save_goal_note(p_goal_id uuid, p_content text)
returns public.daily_notes
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_row public.daily_notes;
begin
  if public.my_profile_id() is null then
    raise exception 'not_member' using errcode = '42501';
  end if;

  if coalesce(btrim(p_content), '') = '' then
    delete from public.daily_notes
    where goal_id = p_goal_id and owner_id = public.my_profile_id() and date = public.kst_today();
    return null;
  end if;

  insert into public.daily_notes (owner_id, goal_id, content)
  values (public.my_profile_id(), p_goal_id, btrim(p_content))
  on conflict (goal_id, date) do update set content = excluded.content
  returning * into v_row;
  return v_row;
end $$;

-- Kept for the previously deployed app: writes to my first active routine.
create or replace function public.save_note(p_content text)
returns public.daily_notes
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_goal uuid;
begin
  if public.my_profile_id() is null then
    raise exception 'not_member' using errcode = '42501';
  end if;
  select id into v_goal from public.goals
  where owner_id = public.my_profile_id() and active
  order by sort_order, created_at
  limit 1;
  if v_goal is null then
    raise exception 'no_routine' using errcode = 'P0001';
  end if;
  return public.save_goal_note(v_goal, p_content);
end $$;

-- Add a routine for myself.
create or replace function public.add_goal(p_title text)
returns public.goals
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_row public.goals;
begin
  if public.my_profile_id() is null then
    raise exception 'not_member' using errcode = '42501';
  end if;
  insert into public.goals (owner_id, title)
  values (public.my_profile_id(), p_title)
  returning * into v_row;
  return v_row;
end $$;

create trigger goals_after_rename after update of title on public.goals
  for each row when (new.title is distinct from old.title)
  execute function public.goals_after_rename();

revoke execute on function public.save_goal_note(uuid, text), public.save_note(text), public.add_goal(text),
                           public.goals_before_insert(), public.goals_before_update(), public.snapshot_goal_title(),
                           public.goals_after_rename()
  from public, anon;
grant execute on function public.save_goal_note(uuid, text), public.save_note(text), public.add_goal(text)
  to authenticated;
