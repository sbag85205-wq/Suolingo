-- Around applying 20261114000000_fortune_three_draws.sql on a DB that already has cookies
-- (-v phase=before | after).
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned
create or replace function pg_temp.expect(ok boolean, label text) returns text language plpgsql as $$
begin if not coalesce(ok, false) then raise exception 'FAIL: %', label; end if; return 'PASS ' || label; end $$;
select :'phase' = 'before' as is_before \gset
\if :is_before
create table public._snap as select
  (select count(*) from public.daily_fortunes) n,
  (select md5(string_agg(id::text || profile_id::text || fortune_date::text || coalesce(message_id::text, '') || message_text || category || created_at::text, ',' order by id)) from public.daily_fortunes) fp;
select 'snapshot taken';
\else
select pg_temp.expect((select n from public._snap) = (select count(*) from public.daily_fortunes), 'no cookie rows added or removed');
select pg_temp.expect((select fp from public._snap) = (select md5(string_agg(id::text || profile_id::text || fortune_date::text || coalesce(message_id::text, '') || message_text || category || created_at::text, ',' order by id)) from public.daily_fortunes), 'cookie content/date/person/category unchanged');
select pg_temp.expect((select count(*) from public.fortune_draws) = (select count(*) from public.daily_fortunes), 'exactly one draw per existing cookie (no duplicates)');
select pg_temp.expect(not exists (select 1 from public.fortune_draws d join public.daily_fortunes f on f.id = d.daily_fortune_id
                                  where d.draw_number <> 1 or d.message_text <> f.message_text or d.category <> f.category
                                     or d.profile_id <> f.profile_id or d.fortune_date <> f.fortune_date or d.created_at <> f.created_at), 'each old cookie = draw #1 with the same data');
select pg_temp.expect(not exists (select 1 from public.daily_fortunes f where f.selected_draw_id is null
                                  or not exists (select 1 from public.fortune_draws d where d.id = f.selected_draw_id and d.draw_number = 1)), 'old cookie stays selected');
drop table public._snap;
select 'UPGRADE CHECK PASSED';
\endif
