-- Run on a DB that has migrations up to 20261111 + upgrade_routines_pre.sql data, BEFORE and AFTER
-- applying 20261112000000_shared_quote_fortunes.sql:  psql -v phase=before|after -f this_file
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned
create or replace function pg_temp.expect(ok boolean, label text) returns text language plpgsql as $$
begin if not coalesce(ok, false) then raise exception 'FAIL: %', label; end if; return 'PASS ' || label; end $$;
select :'phase' = 'before' as is_before \gset
\if :is_before
create table public._snap as select (select count(*) from public.daily_messages) messages,
  (select string_agg(id || '|' || author_id || '|' || content || '|' || date, ',' order by id) from public.daily_messages) msg_rows,
  (select count(*) from public.goals) goals, (select count(*) from public.daily_checks) checks,
  (select count(*) from public.daily_notes) notes, (select count(*) from public.profiles) profiles;
select 'snapshot taken';
\else
select pg_temp.expect((select messages from public._snap) = (select count(*) from public.daily_messages), 'no 명언 lost');
select pg_temp.expect((select msg_rows from public._snap) = (select string_agg(id || '|' || author_id || '|' || content || '|' || date, ',' order by id) from public.daily_messages), '명언 text/author/date unchanged');
select pg_temp.expect(not exists (select 1 from public.daily_messages where last_editor_id is distinct from author_id or version <> 1), 'existing 명언: last editor = author, version 1');
select pg_temp.expect((select goals from public._snap) = (select count(*) from public.goals) and (select checks from public._snap) = (select count(*) from public.daily_checks)
                      and (select notes from public._snap) = (select count(*) from public.daily_notes) and (select profiles from public._snap) = (select count(*) from public.profiles), 'routines/checks/notes/profiles unchanged');
select pg_temp.expect((select count(*) from public.daily_fortunes) = 0 and (select count(*) from public.fortune_messages) >= 60, 'fortune tables created (empty results, 60+ messages)');
drop table public._snap;
select 'UPGRADE CHECK PASSED';
\endif
