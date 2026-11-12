-- Around applying 20261115000000_interpretation_reactions.sql on a DB that already
-- has data (-v phase=before | after). Fails loudly if anything existing changed.
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned
create or replace function pg_temp.expect(ok boolean, label text) returns text language plpgsql as $$
begin if not coalesce(ok, false) then raise exception 'FAIL: %', label; end if; return 'PASS ' || label; end $$;
create or replace function pg_temp.fp() returns table (k text, n bigint, h text) language sql as $$
  select 'messages', count(*), md5(coalesce(string_agg(id::text || couple_id::text || author_id::text || coalesce(last_editor_id::text, '') || date::text
                                            || content || version::text || created_at::text || updated_at::text, ',' order by id), '')) from public.daily_messages
  union all select 'notes', count(*), md5(coalesce(string_agg(id::text || owner_id::text || coalesce(goal_id::text, '') || coalesce(goal_title, '') || date::text || content || updated_at::text, ',' order by id), '')) from public.daily_notes
  union all select 'checks', count(*), md5(coalesce(string_agg(id::text || goal_id::text || owner_id::text || date::text || completed::text || coalesce(goal_title, ''), ',' order by id), '')) from public.daily_checks
  union all select 'goals', count(*), md5(coalesce(string_agg(id::text || owner_id::text || title || active::text || start_date::text || coalesce(archived_at::text, ''), ',' order by id), '')) from public.goals
  union all select 'profiles', count(*), md5(coalesce(string_agg(id::text || nickname || avatar_id || slot::text, ',' order by id), '')) from public.profiles
  union all select 'fortunes', count(*), md5(coalesce(string_agg(id::text || message_text || category || coalesce(selected_draw_id::text, ''), ',' order by id), '')) from public.daily_fortunes
  union all select 'draws', count(*), md5(coalesce(string_agg(id::text || message_text || draw_number::text, ',' order by id), '')) from public.fortune_draws
$$;
select :'phase' = 'before' as is_before \gset
\if :is_before
create table public._snap as select * from pg_temp.fp();
select k || ' ' || n from public._snap order by k;
\else
select pg_temp.expect(not exists (select k, n, h from public._snap except select * from pg_temp.fp())
                      and (select count(*) from public._snap) = 7, 'every existing table: same rows, same values (' || (select string_agg(k || '=' || n, ' ' order by k) from public._snap) || ')');
select pg_temp.expect(not exists (select 1 from public.daily_messages where interpretation is not null or interpretation_version <> 0
                                  or interpretation_editor_id is not null or interpretation_updated_at is not null), 'existing 명언: 해석 starts empty, text not split');
select pg_temp.expect((select count(*) from public.routine_reactions) = 0, 'reactions table starts empty');
drop table public._snap;
select 'UPGRADE CHECK PASSED';
\endif
