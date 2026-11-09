-- Security / constraint tests for the migration.
-- Run against a THROWAWAY database (see README "DB 테스트"). Every block
-- prints PASS or raises. Users: u1, u2 = the couple, u3 = stranger, u4 = u1's new phone.
\set ON_ERROR_STOP 1
\set QUIET 1
\pset tuples_only on
\pset format unaligned

insert into auth.users (id) values
  ('00000000-0000-0000-0000-000000000001'), ('00000000-0000-0000-0000-000000000002'),
  ('00000000-0000-0000-0000-000000000003'), ('00000000-0000-0000-0000-000000000004');

create or replace function pg_temp.as_user(u text) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', false);
  perform set_config('request.jwt.claim.sub', u, false);
end $$;
create or replace function pg_temp.expect_error(sql text, want text) returns text language plpgsql as $$
begin
  execute sql;
  raise exception 'FAIL: expected error % for: %', want, sql;
exception when others then
  if sqlerrm like '%' || want || '%' then return 'PASS ' || want; end if;
  raise exception 'FAIL: got "%" (wanted %) for: %', sqlerrm, want, sql;
end $$;
create or replace function pg_temp.expect(ok boolean, label text) returns text language plpgsql as $$
begin
  if not ok then raise exception 'FAIL: %', label; end if;
  return 'PASS ' || label;
end $$;

-- 1. the browser can never call the gate functions
select pg_temp.as_user('00000000-0000-0000-0000-000000000001');
select pg_temp.expect_error($$select public.gate_join('00000000-0000-0000-0000-000000000001','x','green','h')$$, 'permission denied');
reset role;

-- 2. two people can join, the third cannot
set role service_role;
select pg_temp.expect((public.gate_join('00000000-0000-0000-0000-000000000001', '수오', 'green', 'hash-u1')->>'slot') = '1', 'u1 gets slot 1');
select pg_temp.expect((public.gate_join('00000000-0000-0000-0000-000000000002', '링고', 'sky',   'hash-u2')->>'slot') = '2', 'u2 gets slot 2');
select pg_temp.expect_error($$select public.gate_join('00000000-0000-0000-0000-000000000003','침입자','pink','hash-u3')$$, 'couple_full');
select pg_temp.expect_error($$select public.gate_join('00000000-0000-0000-0000-000000000001','again','pink','hash-x')$$, 'already_member');
select pg_temp.expect((select count(*) from public.goals) = 2, 'default goals created');
reset role;

-- 3. a stranger with a valid session sees nothing and writes nothing
select pg_temp.as_user('00000000-0000-0000-0000-000000000003');
select pg_temp.expect((select count(*) from public.profiles) = 0, 'stranger sees no profiles');
select pg_temp.expect((select count(*) from public.goals) = 0, 'stranger sees no goals');
select pg_temp.expect_error($$select public.post_message('hi')$$, 'not_member');
select pg_temp.expect_error($$select * from private.recovery_codes$$, 'permission denied');
reset role;
set role anon;
select pg_temp.expect_error($$select * from public.profiles$$, 'permission denied');
reset role;

-- 4. one 한마디 per day; only the author edits it
select pg_temp.as_user('00000000-0000-0000-0000-000000000001');
select pg_temp.expect((public.post_message('  오늘도 한 걸음씩!  ')).content = '오늘도 한 걸음씩!', 'u1 writes today''s message (trimmed)');
select pg_temp.expect((public.post_message('수정했어')).content = '수정했어', 'u1 edits own message');
select pg_temp.expect_error($$insert into public.daily_messages (couple_id, author_id, content, date) select couple_id, id, 'past', '2020-01-01' from public.profiles where slot = 1$$, 'permission denied');
select pg_temp.as_user('00000000-0000-0000-0000-000000000002');
select pg_temp.expect_error($$select public.post_message('나도 쓸래')$$, 'taken');
update public.daily_messages set content = 'hacked';
select pg_temp.expect((select content from public.daily_messages where date = public.kst_today()) = '수정했어', 'u2 cannot edit u1''s message');
select pg_temp.expect_error($$update public.daily_messages set author_id = public.my_profile_id()$$, 'permission denied');
select pg_temp.expect_error($$delete from public.daily_messages$$, 'permission denied');
select pg_temp.expect((select count(*) from public.daily_messages) = 1, 'u2 can read the message');
reset role;

-- 5. checks: only my goal, only today, no duplicates
select pg_temp.as_user('00000000-0000-0000-0000-000000000001');
select pg_temp.expect((public.set_check((select id from public.goals where owner_id = public.my_profile_id()), true)).completed, 'u1 checks own goal');
select pg_temp.expect(not (public.set_check((select id from public.goals where owner_id = public.my_profile_id()), false)).completed, 'u1 un-checks');
select public.set_check((select id from public.goals where owner_id = public.my_profile_id()), true);
select pg_temp.expect((select count(*) from public.daily_checks) = 1, 'toggling keeps a single row');
select pg_temp.expect_error($$select public.set_check((select id from public.goals where owner_id <> public.my_profile_id()), true)$$, 'row-level security');
reset role;
insert into public.daily_checks (goal_id, owner_id, date, completed)
  select id, owner_id, public.kst_today() - 1, false from public.goals g where g.title = '운동하기';
select pg_temp.as_user('00000000-0000-0000-0000-000000000001');
update public.daily_checks set completed = true where date < public.kst_today();
select pg_temp.expect((select not completed from public.daily_checks where date < public.kst_today()), 'past days are read-only');
select pg_temp.as_user('00000000-0000-0000-0000-000000000002');
update public.daily_checks set completed = false;
select pg_temp.expect((select bool_or(completed) from public.daily_checks where date = public.kst_today()), 'u2 cannot toggle u1''s check');
select pg_temp.expect((select count(*) from public.daily_checks) = 2, 'u2 sees u1''s checks');
reset role;

-- 5b. past 오늘의 명언 (daily_messages) are read-only, even for their author
insert into public.daily_messages (couple_id, author_id, date, content)
  select couple_id, id, public.kst_today() - 400, '1년도 더 된 명언' from public.profiles where slot = 1;
select pg_temp.as_user('00000000-0000-0000-0000-000000000001');
update public.daily_messages set content = '과거 수정' where date < public.kst_today();
select pg_temp.expect((select content from public.daily_messages where date < public.kst_today()) = '1년도 더 된 명언', 'author cannot edit a past 명언');
select pg_temp.as_user('00000000-0000-0000-0000-000000000002');
update public.daily_messages set content = '남의 과거 수정' where date < public.kst_today();
select pg_temp.expect((select content from public.daily_messages where date < public.kst_today()) = '1년도 더 된 명언', 'partner cannot edit a past 명언');
select pg_temp.expect((select count(*) from public.daily_messages where date < public.kst_today()) = 1, 'partner can read a past 명언');
reset role;

-- 6. profiles: only mine, only nickname/avatar
select pg_temp.as_user('00000000-0000-0000-0000-000000000002');
update public.profiles set nickname = '바보' where slot = 1;
select pg_temp.expect((select nickname from public.profiles where slot = 1) = '수오', 'u2 cannot rename u1');
update public.profiles set nickname = '링고링고' where id = public.my_profile_id();
select pg_temp.expect((select nickname from public.profiles where slot = 2) = '링고링고', 'u2 renames self');
select pg_temp.expect_error($$update public.profiles set slot = 1 where id = public.my_profile_id()$$, 'permission denied');
select pg_temp.expect_error($$update public.profiles set avatar_id = 'dragon' where id = public.my_profile_id()$$, 'check constraint');
update public.goals set title = '해킹' where owner_id <> public.my_profile_id();
select pg_temp.expect((select count(*) from public.goals where title = '해킹') = 0, 'u2 cannot rename u1''s goal');
reset role;

-- 6b. routine notes (루틴 한줄평): mine only, today only, one per day, 300 chars
select pg_temp.as_user('00000000-0000-0000-0000-000000000002');
select pg_temp.expect((public.save_note('주인공의 선택이 인상 깊었어')).content = '주인공의 선택이 인상 깊었어', 'u2 saves a note');
select pg_temp.expect((public.save_note('수정한 한줄평')).content = '수정한 한줄평', 'u2 edits own note');
select pg_temp.expect((select count(*) from public.daily_notes) = 1, 'one note per person per day');
select pg_temp.expect_error($$select public.save_note(repeat('가', 301))$$, 'check constraint');
select pg_temp.as_user('00000000-0000-0000-0000-000000000001');
select pg_temp.expect((select count(*) from public.daily_notes) = 1, 'u1 can read u2''s note');
update public.daily_notes set content = 'hacked';
delete from public.daily_notes;
select pg_temp.expect((select content from public.daily_notes) = '수정한 한줄평', 'u1 cannot edit/delete u2''s note');
select pg_temp.expect((public.save_note('푸시업 3개, 윗몸일으키기 2개 성공!')).owner_id = public.my_profile_id(), 'u1 saves own note (independent of checks)');
reset role;
insert into public.daily_notes (owner_id, date, content)
  select id, public.kst_today() - 1, '어제 기록' from public.profiles where slot = 2;
select pg_temp.as_user('00000000-0000-0000-0000-000000000002');
update public.daily_notes set content = '어제 고침' where date < public.kst_today();
select pg_temp.expect((select content from public.daily_notes where date < public.kst_today()) = '어제 기록', 'past notes are read-only');
select public.save_note('  ');
select pg_temp.expect((select count(*) from public.daily_notes where date = public.kst_today() and owner_id = public.my_profile_id()) = 0, 'empty save clears today''s note');
select pg_temp.as_user('00000000-0000-0000-0000-000000000003');
select pg_temp.expect((select count(*) from public.daily_notes) = 0, 'stranger sees no notes');
select pg_temp.expect_error($$select public.save_note('hi')$$, 'not_member');
reset role;

-- 7. recovery: code moves u1 to a new device and is rotated
set role service_role;
select pg_temp.expect_error($$select public.gate_recover('00000000-0000-0000-0000-000000000004','wrong','new')$$, 'invalid_code');
select pg_temp.expect((public.gate_recover('00000000-0000-0000-0000-000000000004','hash-u1','hash-u1-v2')->>'profile_id') is not null, 'u4 recovers u1');
select pg_temp.expect_error($$select public.gate_recover('00000000-0000-0000-0000-000000000003','hash-u1','x')$$, 'invalid_code');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-000000000004');
select pg_temp.expect((select nickname from public.profiles where id = public.my_profile_id()) = '수오', 'u4 is now 수오');
select pg_temp.expect(public.my_device_count() = 2, 'two devices linked');
select pg_temp.expect(public.forget_other_devices() = 1, 'u4 unlinks old device');
select pg_temp.as_user('00000000-0000-0000-0000-000000000001');
select pg_temp.expect((select count(*) from public.profiles) = 0, 'old device lost access');
reset role;

-- 8. rate limit: the 6th failure from one IP within an hour is locked
set role service_role;
select public.gate_begin_attempt('join', 'ip-a', null) from generate_series(1, 5);
select pg_temp.expect_error($$select public.gate_begin_attempt('join', 'ip-a', null)$$, 'locked');
select pg_temp.expect(public.gate_begin_attempt('join', 'ip-b', null) > 0, 'other IP still allowed');
-- global cap: 20 failures / 24h across all IPs
select public.gate_begin_attempt('join', 'ip-' || g, null) from generate_series(100, 113) g;
select pg_temp.expect_error($$select public.gate_begin_attempt('join', 'ip-new', null)$$, 'locked');
reset role;

select 'ALL TESTS PASSED';
