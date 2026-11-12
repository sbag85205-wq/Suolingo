-- =====================================================================
-- 1) 명언 해석: one shared interpretation per day's 명언, edited separately
-- 2) 루틴 한줄평 이모티콘 반응: the partner reacts to a finished routine's 한줄평
--
-- Data safety
--   * No row is deleted or rewritten. daily_messages gets 4 new columns that
--     start empty (interpretation NULL, interpretation_version 0); content,
--     author, last editor, version, created_at and updated_at stay as they are.
--   * routine_reactions is a new, empty table.
-- =====================================================================

-- ------------------------------------------------------------ 1. 명언 해석
alter table public.daily_messages
  add column interpretation            text check (interpretation is null or char_length(btrim(interpretation)) between 1 and 300),
  add column interpretation_editor_id  uuid references public.profiles (id) on delete set null,
  add column interpretation_updated_at timestamptz,
  add column interpretation_version    integer not null default 0;

-- The 명언 and its 해석 are tracked separately: saving one never changes the
-- other's text, last editor, time or version. Set by the server only.
-- (Replaces the generic updated_at trigger on this table, which would move
--  the 명언's "saved at" time whenever only the 해석 changed.)
drop trigger daily_messages_updated_at on public.daily_messages;

create or replace function public.daily_messages_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_me uuid := public.my_profile_id();
begin
  if tg_op = 'INSERT' then
    new.last_editor_id := coalesce(v_me, new.last_editor_id, new.author_id);
    new.version := 1;
    new.interpretation := null;              -- a 해석 is added afterwards, on its own
    new.interpretation_editor_id := null;
    new.interpretation_updated_at := null;
    new.interpretation_version := 0;
    return new;
  end if;

  new.author_id := old.author_id;            -- first author never changes

  if new.content is distinct from old.content then
    new.last_editor_id := coalesce(v_me, new.last_editor_id, old.last_editor_id);
    new.version := old.version + 1;
    new.updated_at := now();
  else
    new.last_editor_id := old.last_editor_id;
    new.version := old.version;
    new.updated_at := old.updated_at;
  end if;

  if new.interpretation is distinct from old.interpretation then
    new.interpretation_editor_id := coalesce(v_me, new.interpretation_editor_id, old.interpretation_editor_id);
    new.interpretation_version := old.interpretation_version + 1;
    new.interpretation_updated_at := now();
  else
    new.interpretation_editor_id := old.interpretation_editor_id;
    new.interpretation_version := old.interpretation_version;
    new.interpretation_updated_at := old.interpretation_updated_at;
  end if;
  return new;
end $$;

-- same update policy as the 명언 text (either of us, today's row only)
grant update (interpretation) on public.daily_messages to authenticated;

-- Write or edit today's 해석.
--   p_expected_version = interpretation_version the editor started from.
--   Someone saved in between → nothing is overwritten, 'conflict' is raised.
--   No 명언 today yet → 'no_message' (a 해석 belongs to a 명언).
create or replace function public.save_interpretation(p_text text, p_expected_version integer)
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
  if coalesce(btrim(p_text), '') = '' then
    raise exception 'empty' using errcode = 'P0001';
  end if;

  update public.daily_messages
  set interpretation = btrim(p_text)
  where couple_id = public.my_couple_id() and date = public.kst_today()
    and interpretation_version = p_expected_version
  returning * into v_row;

  if v_row.id is null then
    if not exists (select 1 from public.daily_messages
                   where couple_id = public.my_couple_id() and date = public.kst_today()) then
      raise exception 'no_message' using errcode = 'P0001';
    end if;
    raise exception 'conflict' using errcode = 'P0001',
      hint = 'Today''s 해석 was changed by the other person; reload and try again.';
  end if;
  return v_row;
end $$;

revoke execute on function public.save_interpretation(text, integer) from public, anon;
grant execute on function public.save_interpretation(text, integer) to authenticated;

-- ------------------------------------------------- 2. 한줄평 이모티콘 반응
-- Keyed by routine + day (+ who reacted), not by the note row: clearing or
-- rewriting a 한줄평 deletes/replaces that row, and reactions must not vanish
-- with it. The app shows reactions only while the routine is done and its
-- 한줄평 is non-empty; the stored reaction stays either way.
create table public.routine_reactions (
  id            uuid primary key default gen_random_uuid(),
  couple_id     uuid not null references public.couples (id) on delete cascade,
  goal_id       uuid not null references public.goals (id) on delete cascade,
  note_owner_id uuid not null references public.profiles (id) on delete cascade,
  date          date not null,
  reactor_id    uuid not null references public.profiles (id) on delete cascade,
  emoji         text not null check (emoji in ('❤️', '👏', '🔥', '🥹', '💚')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (goal_id, date, reactor_id),                 -- one reaction per person per 한줄평
  check (reactor_id <> note_owner_id)                 -- never on my own 한줄평
);
create index routine_reactions_couple_date_idx on public.routine_reactions (couple_id, date);

alter table public.routine_reactions enable row level security;
revoke all on public.routine_reactions from anon, authenticated;
grant select on public.routine_reactions to authenticated;          -- writes only via set_reaction()
create policy "reactions: read both" on public.routine_reactions
  for select to authenticated using (couple_id = public.my_couple_id());

alter publication supabase_realtime add table public.routine_reactions;

-- React to the partner's 한줄평 for one routine, today only.
--   p_emoji = one of the 5 → set (replaces my previous one); NULL → remove mine.
--   Idempotent: repeating the same request gives the same result.
create or replace function public.set_reaction(p_goal_id uuid, p_date date, p_emoji text)
returns public.routine_reactions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me     uuid := public.my_profile_id();
  v_couple uuid := public.my_couple_id();
  v_owner  uuid;
  v_row    public.routine_reactions;
begin
  if v_me is null then
    raise exception 'not_member' using errcode = '42501';
  end if;
  if p_date is distinct from public.kst_today() then
    raise exception 'read_only_day' using errcode = 'P0001';
  end if;

  select g.owner_id into v_owner
  from public.goals g join public.profiles p on p.id = g.owner_id
  where g.id = p_goal_id and p.couple_id = v_couple;
  if v_owner is null then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if v_owner = v_me then
    raise exception 'own_note' using errcode = 'P0001';
  end if;

  if p_emoji is null then
    delete from public.routine_reactions where goal_id = p_goal_id and date = p_date and reactor_id = v_me;
    return null;
  end if;

  if p_emoji not in ('❤️', '👏', '🔥', '🥹', '💚') then
    raise exception 'bad_emoji' using errcode = 'P0001';
  end if;
  -- only a finished routine with a written 한줄평
  if not exists (select 1 from public.daily_notes n
                 where n.goal_id = p_goal_id and n.date = p_date and btrim(n.content) <> '')
     or not exists (select 1 from public.daily_checks c
                    where c.goal_id = p_goal_id and c.date = p_date and c.completed) then
    raise exception 'note_not_ready' using errcode = 'P0001';
  end if;

  insert into public.routine_reactions (couple_id, goal_id, note_owner_id, date, reactor_id, emoji)
  values (v_couple, p_goal_id, v_owner, p_date, v_me, p_emoji)
  on conflict (goal_id, date, reactor_id) do update set emoji = excluded.emoji, updated_at = now()
  returning * into v_row;
  return v_row;
end $$;

revoke execute on function public.set_reaction(uuid, date, text) from public, anon, authenticated;
grant execute on function public.set_reaction(uuid, date, text) to authenticated;
