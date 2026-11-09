-- Run on a throwaway DB that has ONLY the first two migrations. Creates data the
-- way the old app did, so upgrade_routines_post.sql can check nothing was lost.
\set ON_ERROR_STOP 1
insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000a1'), ('00000000-0000-0000-0000-0000000000a2');
set role service_role;
select public.gate_join('00000000-0000-0000-0000-0000000000a1', '수현', 'pink', 'h1');
select public.gate_join('00000000-0000-0000-0000-0000000000a2', '링고', 'green', 'h2');
reset role;
-- history written with the old app (a few past days + today)
insert into public.daily_checks (goal_id, owner_id, date, completed)
  select g.id, g.owner_id, public.kst_today() - d, d % 2 = 0 from public.goals g, generate_series(0, 3) d;
insert into public.daily_notes (owner_id, date, content)
  select p.id, public.kst_today() - d, p.nickname || ' 기록 ' || d from public.profiles p, generate_series(0, 2) d;
insert into public.daily_messages (couple_id, author_id, date, content)
  select couple_id, id, public.kst_today() - 1, '어제 명언' from public.profiles where slot = 1;
update public.goals set created_at = now() - interval '5 days';
create table public._before as
  select (select count(*) from public.daily_checks) checks, (select count(*) from public.daily_notes) notes,
         (select count(*) from public.daily_messages) messages, (select count(*) from public.goals) goals,
         (select count(*) from public.profiles) profiles,
         (select string_agg(content, '|' order by content) from public.daily_notes) note_text;
