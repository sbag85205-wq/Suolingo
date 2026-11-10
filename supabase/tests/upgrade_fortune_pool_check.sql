-- Run on a DB migrated up to 20261112 that already has drawn cookies, with -v phase=before|after
-- around applying 20261113000000_fortune_pool_refresh.sql.
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned
create or replace function pg_temp.expect(ok boolean, label text) returns text language plpgsql as $$
begin if not coalesce(ok, false) then raise exception 'FAIL: %', label; end if; return 'PASS ' || label; end $$;
select :'phase' = 'before' as is_before \gset
\if :is_before
create table public._snap as select
  (select count(*) from public.fortune_messages) pool_rows,
  (select md5(string_agg(id || '|' || profile_id || '|' || fortune_date || '|' || coalesce(message_id::text, '') || '|' || message_text || '|' || category, ',' order by id)) from public.daily_fortunes) results;
select 'snapshot taken';
\else
select pg_temp.expect((select pool_rows from public._snap) <= (select count(*) from public.fortune_messages), 'no message row deleted');
select pg_temp.expect((select results from public._snap) = (select md5(string_agg(id || '|' || profile_id || '|' || fortune_date || '|' || coalesce(message_id::text, '') || '|' || message_text || '|' || category, ',' order by id)) from public.daily_fortunes), 'drawn cookies untouched (incl. old 응원)');
select pg_temp.expect(not exists (select 1 from public.fortune_messages where active and category = 'cheer'), 'no active 응원 messages');
select pg_temp.expect((select count(*) from public.fortune_messages where active) >= 50, '50+ active messages');
select pg_temp.expect((select count(*) from public.fortune_messages where active and category = 'quote') >= 20 and (select count(*) from public.fortune_messages where active and category = 'advice') >= 20, '명언 20+ and 조언 20+');
drop table public._snap;
select 'UPGRADE CHECK PASSED';
\endif
