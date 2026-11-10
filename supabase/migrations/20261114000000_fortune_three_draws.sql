-- =====================================================================
-- 포춘쿠키: 하루 최대 3번 뽑고, 그중 하나를 골라 그날의 포춘쿠키로.
--
-- Model
--   daily_fortunes  (unchanged meaning: one row per person per KST day)
--                   message_id / message_text / category now always mirror the
--                   SELECTED draw, so older app versions keep showing the choice.
--                   + selected_draw_id, + updated_at
--   fortune_draws   NEW: the draws of that day, draw_number 1..3 (unique per day)
--                   → a 4th draw cannot exist, even with concurrent requests.
--
-- Data safety
--   Every existing daily_fortunes row becomes draw #1 of its day (same message,
--   category, date, person, created_at) and stays selected. Nothing is deleted;
--   existing columns keep their values.
-- =====================================================================

create table public.fortune_draws (
  id               uuid primary key default gen_random_uuid(),
  daily_fortune_id uuid not null references public.daily_fortunes (id) on delete cascade,
  couple_id        uuid not null references public.couples (id) on delete cascade,
  profile_id       uuid not null references public.profiles (id) on delete cascade,
  fortune_date     date not null,
  draw_number      smallint not null check (draw_number between 1 and 3),  -- max 3 a day
  message_id       integer references public.fortune_messages (id) on delete set null,
  message_text     text not null,
  category         text not null check (category in ('cheer', 'quote', 'advice')),
  created_at       timestamptz not null default now(),
  unique (daily_fortune_id, draw_number),
  unique (daily_fortune_id, message_text),           -- no repeated phrase within a day
  unique (id, daily_fortune_id)                      -- target for the "selected draw" FK
);
create index fortune_draws_couple_date_idx on public.fortune_draws (couple_id, fortune_date);

alter table public.daily_fortunes
  add column selected_draw_id uuid,
  add column updated_at timestamptz not null default now();

-- move existing results: each becomes draw #1 of its day, selected
insert into public.fortune_draws (daily_fortune_id, couple_id, profile_id, fortune_date, draw_number,
                                  message_id, message_text, category, created_at)
select id, couple_id, profile_id, fortune_date, 1, message_id, message_text, category, created_at
from public.daily_fortunes;

update public.daily_fortunes f
set selected_draw_id = d.id, updated_at = f.created_at
from public.fortune_draws d
where d.daily_fortune_id = f.id and d.draw_number = 1;

-- the selected draw must be one of THIS row's draws (same person, same day)
alter table public.daily_fortunes
  add constraint daily_fortunes_selected_draw_fkey
  foreign key (selected_draw_id, id) references public.fortune_draws (id, daily_fortune_id)
  deferrable initially deferred;

-- ------------------------------------------------------------------ RLS
alter table public.fortune_draws enable row level security;
revoke all on public.fortune_draws from anon, authenticated;
grant select on public.fortune_draws to authenticated;           -- no client writes at all
create policy "draws: read both" on public.fortune_draws
  for select to authenticated using (couple_id = public.my_couple_id());
-- daily_fortunes: still select-only for clients (unchanged)

alter publication supabase_realtime add table public.fortune_draws;

-- ------------------------------------------------------------ functions
-- Internal: draw the next cookie for the caller today. Not callable by clients.
create or replace function public._draw_next_fortune(p_me uuid, p_couple uuid)
returns public.fortune_draws
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day   public.daily_fortunes;
  v_n     smallint;
  v_msg   record;
  v_cat   text;
  v_draw  public.fortune_draws;
begin
  -- one row per person per day; lock it so concurrent draws run one at a time
  insert into public.daily_fortunes (couple_id, profile_id, message_text, category)
  values (p_couple, p_me, '', 'quote')
  on conflict (profile_id, fortune_date) do nothing;
  select * into v_day from public.daily_fortunes
  where profile_id = p_me and fortune_date = public.kst_today()
  for update;

  select count(*) + 1 into v_n from public.fortune_draws where daily_fortune_id = v_day.id;
  if v_n > 3 then
    raise exception 'no_draws_left' using errcode = 'P0001';
  end if;

  v_cat := (array['quote', 'advice'])[1 + floor(random() * 2)::int];

  -- Priority: never a phrase I already got today (hard rule), then avoid the
  -- partner's phrases today, then my phrases of the last 30 days, then prefer
  -- the random category. With 60 active messages this always finds one.
  select m.id, m.text, m.category into v_msg
  from public.fortune_messages m
  where m.active and m.category in ('quote', 'advice')
    and m.text not in (select d.message_text from public.fortune_draws d where d.daily_fortune_id = v_day.id)
  order by
    (m.text in (select d.message_text from public.fortune_draws d
                where d.couple_id = p_couple and d.fortune_date = public.kst_today() and d.profile_id <> p_me)),
    (m.text in (select d.message_text from public.fortune_draws d
                where d.profile_id = p_me and d.fortune_date > public.kst_today() - 30)),
    (m.category <> v_cat),
    random()
  limit 1;

  if v_msg.id is null then
    raise exception 'no_fortunes' using errcode = 'P0001';
  end if;

  insert into public.fortune_draws (daily_fortune_id, couple_id, profile_id, fortune_date, draw_number,
                                    message_id, message_text, category)
  values (v_day.id, p_couple, p_me, v_day.fortune_date, v_n, v_msg.id, v_msg.text, v_msg.category)
  returning * into v_draw;

  -- the first draw of the day is selected automatically
  if v_n = 1 then
    update public.daily_fortunes
    set selected_draw_id = v_draw.id, message_id = v_draw.message_id, message_text = v_draw.message_text,
        category = v_draw.category, updated_at = now()
    where id = v_day.id;
  end if;
  return v_draw;
end $$;

-- Draw one more cookie today (1st, 2nd or 3rd). Raises 'no_draws_left' after 3.
create or replace function public.draw_fortune_more()
returns public.fortune_draws
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.my_profile_id() is null then
    raise exception 'not_member' using errcode = '42501';
  end if;
  return public._draw_next_fortune(public.my_profile_id(), public.my_couple_id());
end $$;

-- Kept for the previously deployed app: returns today's row, drawing the first cookie if needed.
create or replace function public.draw_fortune()
returns public.daily_fortunes
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.daily_fortunes;
begin
  if public.my_profile_id() is null then
    raise exception 'not_member' using errcode = '42501';
  end if;
  -- take the day's row lock FIRST, then decide: concurrent calls wait here and
  -- then see the first call's cookie instead of drawing extra ones
  insert into public.daily_fortunes (couple_id, profile_id, message_text, category)
  values (public.my_couple_id(), public.my_profile_id(), '', 'quote')
  on conflict (profile_id, fortune_date) do nothing;
  select * into v_row from public.daily_fortunes
  where profile_id = public.my_profile_id() and fortune_date = public.kst_today()
  for update;
  if v_row.selected_draw_id is null then
    perform public._draw_next_fortune(public.my_profile_id(), public.my_couple_id());
    select * into v_row from public.daily_fortunes
    where profile_id = public.my_profile_id() and fortune_date = public.kst_today();
  end if;
  return v_row;
end $$;

-- Choose which of TODAY's own draws is the day's cookie. Costs no draw.
create or replace function public.select_fortune(p_draw_id uuid)
returns public.daily_fortunes
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_draw public.fortune_draws;
  v_row  public.daily_fortunes;
begin
  if public.my_profile_id() is null then
    raise exception 'not_member' using errcode = '42501';
  end if;
  select * into v_draw from public.fortune_draws
  where id = p_draw_id and profile_id = public.my_profile_id() and fortune_date = public.kst_today();
  if not found then
    raise exception 'not_your_draw_today' using errcode = 'P0001';
  end if;
  update public.daily_fortunes
  set selected_draw_id = v_draw.id, message_id = v_draw.message_id, message_text = v_draw.message_text,
      category = v_draw.category, updated_at = now()
  where id = v_draw.daily_fortune_id
  returning * into v_row;
  return v_row;
end $$;

revoke execute on function public._draw_next_fortune(uuid, uuid), public.draw_fortune_more(),
                           public.draw_fortune(), public.select_fortune(uuid) from public, anon, authenticated;
grant execute on function public.draw_fortune_more(), public.draw_fortune(), public.select_fortune(uuid) to authenticated;
