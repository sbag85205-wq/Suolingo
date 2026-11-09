-- Run right after applying 20261111000000_routines.sql on the DB prepared by upgrade_routines_pre.sql.
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned
create or replace function pg_temp.expect(ok boolean, label text) returns text language plpgsql as $$
begin if not coalesce(ok, false) then raise exception 'FAIL: %', label; end if; return 'PASS ' || label; end $$;
select pg_temp.expect((select checks from public._before) = (select count(*) from public.daily_checks), 'no check rows lost');
select pg_temp.expect((select notes from public._before) = (select count(*) from public.daily_notes), 'no note rows lost');
select pg_temp.expect((select note_text from public._before) = (select string_agg(content, '|' order by content) from public.daily_notes), 'note texts unchanged');
select pg_temp.expect((select messages from public._before) = (select count(*) from public.daily_messages), 'no 명언 lost');
select pg_temp.expect((select goals from public._before) = (select count(*) from public.goals), 'no routines lost');
select pg_temp.expect((select profiles from public._before) = (select count(*) from public.profiles), 'profiles unchanged');
select pg_temp.expect(not exists (select 1 from public.daily_notes where goal_id is null), 'every old note linked to a routine');
select pg_temp.expect(not exists (select 1 from public.daily_notes n join public.goals g on g.id = n.goal_id where g.owner_id <> n.owner_id), 'notes linked to their OWN routine');
select pg_temp.expect(not exists (select 1 from public.daily_notes where goal_title is null), 'notes got the routine name');
select pg_temp.expect(not exists (select 1 from public.daily_checks where goal_title is null), 'checks got the routine name');
select pg_temp.expect((select bool_and(start_date = (created_at at time zone 'Asia/Seoul')::date) from public.goals), 'start_date = day the routine was created');
select pg_temp.expect((select bool_and(active and archived_at is null) from public.goals), 'existing routines stay active');
drop table public._before;
select 'UPGRADE CHECK PASSED';
