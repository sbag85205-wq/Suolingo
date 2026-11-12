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

-- 4. one shared 오늘의 명언 per day; either of us can edit today's; stale edits never overwrite
select pg_temp.as_user('00000000-0000-0000-0000-000000000001');
select pg_temp.expect((public.post_message('  오늘도 한 걸음씩!  ', 0)).content = '오늘도 한 걸음씩!', 'u1 writes today''s 명언 (trimmed)');
select pg_temp.expect((select version = 1 and author_id = last_editor_id from public.daily_messages), 'new 명언: version 1, author = last editor');
select pg_temp.expect_error($$select public.post_message('두 번째 명언', 0)$$, 'conflict');
select pg_temp.expect((select count(*) from public.daily_messages) = 1, 'still one 명언 per day');
select pg_temp.expect_error($$insert into public.daily_messages (couple_id, author_id, content, date) select couple_id, id, 'past', '2020-01-01' from public.profiles where slot = 1$$, 'permission denied');
select pg_temp.as_user('00000000-0000-0000-0000-000000000002');
select pg_temp.expect((public.post_message('같이 고친 명언', 1)).content = '같이 고친 명언', 'u2 (not the author) edits today''s 명언');
select pg_temp.expect((select version = 2 and author_id <> last_editor_id and last_editor_id = public.my_profile_id() from public.daily_messages),
                      'author kept, last editor = u2, version 2');
select pg_temp.as_user('00000000-0000-0000-0000-000000000001');
select pg_temp.expect_error($$select public.post_message('옛 버전에서 고침', 1)$$, 'conflict');
select pg_temp.expect((select content from public.daily_messages) = '같이 고친 명언', 'stale edit does not overwrite the newer one');
select pg_temp.expect((public.post_message('수정했어', 2)).content = '수정했어', 'u1 edits again from the latest version');
select pg_temp.expect((select content = '수정했어' and last_editor_id = public.my_profile_id() and author_id = public.my_profile_id()
                               and version = 3 and updated_at >= created_at and position('같이 고친' in content) = 0
                        from public.daily_messages),
                      'A→B→A: text REPLACED (not appended), last editor back to u1, still one row');
select pg_temp.expect_error($$update public.daily_messages set author_id = gen_random_uuid()$$, 'permission denied');
select pg_temp.expect_error($$update public.daily_messages set last_editor_id = null$$, 'permission denied');
select pg_temp.expect_error($$update public.daily_messages set version = 99$$, 'permission denied');
select pg_temp.expect_error($$delete from public.daily_messages$$, 'permission denied');
select pg_temp.as_user('00000000-0000-0000-0000-000000000002');
select pg_temp.expect((select count(*) from public.daily_messages) = 1, 'u2 can read the 명언');
select pg_temp.expect((public.post_message('옛 앱 방식')).content = '옛 앱 방식', 'legacy call (no version) still works for either of us');
select pg_temp.as_user('00000000-0000-0000-0000-000000000003');
update public.daily_messages set content = 'stranger';
select pg_temp.expect_error($$select public.post_message('x', 4)$$, 'not_member');
reset role;
select pg_temp.expect((select content from public.daily_messages) = '옛 앱 방식', 'stranger cannot edit the 명언');
select pg_temp.as_user('00000000-0000-0000-0000-000000000001');
select public.post_message('수정했어', (select version from public.daily_messages));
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

-- 6c. routines: add / rename / archive, per-routine checks and notes
select pg_temp.as_user('00000000-0000-0000-0000-000000000001');
select pg_temp.expect((public.add_goal('  영양제 먹기 ')).title = '영양제 먹기', 'u1 adds a routine (trimmed)');
select pg_temp.expect((select start_date = public.kst_today() and active and archived_at is null and sort_order = 1
                       from public.goals where title = '영양제 먹기'), 'new routine: starts today, active, after existing');
select pg_temp.expect_error($$select public.add_goal('영양제 먹기')$$, 'goals_owner_active_title_key');
select pg_temp.expect_error($$select public.add_goal('')$$, 'check constraint');
select pg_temp.expect_error($$insert into public.goals (owner_id, title) select id, '남의 루틴' from public.profiles where slot = 2$$, 'row-level security');
select pg_temp.expect_error($$delete from public.goals$$, 'permission denied');
-- two routines, independent checks + notes on the same day
select public.set_check((select id from public.goals where title = '영양제 먹기'), true);
select pg_temp.expect((select count(*) from public.daily_checks where owner_id = public.my_profile_id() and date = public.kst_today()) = 2, 'one check row per routine per day');
select public.save_goal_note((select id from public.goals where title = '영양제 먹기'), '비타민 먹었어');
select public.save_goal_note((select id from public.goals where title = '영양제 먹기'), '비타민 D도 먹었어');
select public.save_goal_note((select id from public.goals where title = '운동하기'), '푸시업 10개');
select pg_temp.expect((select count(*) from public.daily_notes where owner_id = public.my_profile_id() and date = public.kst_today()) = 2, 'one note per routine per day (update, not duplicate)');
select pg_temp.expect((select content from public.daily_notes where goal_title = '영양제 먹기') = '비타민 D도 먹었어', 'routine note updated');
select pg_temp.expect_error($$select public.save_goal_note((select id from public.goals where title = '운동하기'), repeat('a', 301))$$, 'check constraint');
-- partner: can read, cannot write on my routines
select pg_temp.as_user('00000000-0000-0000-0000-000000000002');
select pg_temp.expect((select count(*) from public.goals where title = '영양제 먹기') = 1, 'partner sees my new routine');
select pg_temp.expect((select count(*) from public.daily_notes where goal_title = '영양제 먹기') = 1, 'partner reads my routine note');
update public.goals set title = '해킹', active = false where title = '영양제 먹기';
select pg_temp.expect((select active and title = '영양제 먹기' from public.goals where title = '영양제 먹기'), 'partner cannot rename/archive my routine');
select pg_temp.expect_error($$select public.save_goal_note((select id from public.goals where title = '영양제 먹기'), 'x')$$, 'row-level security');
select pg_temp.expect_error($$select public.set_check((select id from public.goals where title = '영양제 먹기'), false)$$, 'row-level security');
update public.daily_notes set content = 'hacked' where goal_title = '영양제 먹기';
select pg_temp.expect((select content from public.daily_notes where goal_title = '영양제 먹기') = '비타민 D도 먹었어', 'partner cannot edit my routine note');
-- rename keeps history under the old name
reset role;
insert into public.daily_checks (goal_id, owner_id, date, completed)
  select id, owner_id, public.kst_today() - 3, true from public.goals where title = '영양제 먹기';
select pg_temp.as_user('00000000-0000-0000-0000-000000000001');
update public.goals set title = '영양제 챙기기' where title = '영양제 먹기';
select pg_temp.expect((select goal_title from public.daily_checks c join public.goals g on g.id = c.goal_id
                       where g.title = '영양제 챙기기' and c.date = public.kst_today() - 3) = '영양제 먹기', 'past record keeps the old routine name');
select pg_temp.expect((select count(*) from public.daily_checks c join public.goals g on g.id = c.goal_id where g.title = '영양제 챙기기') = 2,
                      'rename keeps records on the same routine');
select pg_temp.expect((select goal_title from public.daily_checks c join public.goals g on g.id = c.goal_id
                       where g.title = '영양제 챙기기' and c.date = public.kst_today()) = '영양제 챙기기', 'rename relabels today''s record');
select pg_temp.expect((select goal_title from public.daily_notes n join public.goals g on g.id = n.goal_id
                       where g.title = '영양제 챙기기' and n.date = public.kst_today()) = '영양제 챙기기', 'rename relabels today''s note');
-- archive / restore
update public.goals set active = false where title = '영양제 챙기기';
select pg_temp.expect((select archived_at is not null from public.goals where title = '영양제 챙기기'), 'archive sets archived_at');
select pg_temp.expect_error($$select public.set_check((select id from public.goals where title = '영양제 챙기기'), true)$$, 'row-level security');
select pg_temp.expect_error($$select public.save_goal_note((select id from public.goals where title = '영양제 챙기기'), 'x')$$, 'row-level security');
select pg_temp.expect((select count(*) from public.daily_checks c join public.goals g on g.id = c.goal_id where g.title = '영양제 챙기기') = 2
                      and (select count(*) from public.daily_notes where goal_title = '영양제 챙기기') = 1, 'archived routine keeps its checks and notes');
select pg_temp.expect((public.add_goal('영양제 챙기기')).title = '영양제 챙기기', 'same name can be reused while the old one is archived');
select pg_temp.expect_error($$update public.goals set active = true where title = '영양제 챙기기' and not active$$, 'goals_owner_active_title_key');
update public.goals set title = '영양제(예전)' where title = '영양제 챙기기' and not active;
update public.goals set active = true where title = '영양제(예전)';
select pg_temp.expect((select active and archived_at is null from public.goals where title = '영양제(예전)'), 'restore clears archived_at');
select pg_temp.expect_error($$update public.goals set start_date = '2000-01-01' where owner_id = public.my_profile_id()$$, 'permission denied');
-- legacy app call still works (first active routine)
select pg_temp.expect((public.save_note('예전 앱에서 저장')).goal_id = (select id from public.goals where owner_id = public.my_profile_id() and active order by sort_order, created_at limit 1),
                      'old save_note() writes to the first active routine');
-- cap: 20 routines per person
select public.add_goal('루틴 ' || g) from generate_series(1, 17) g;
select pg_temp.expect((select count(*) from public.goals where owner_id = public.my_profile_id()) = 20, '20 routines allowed');
select pg_temp.expect_error($$select public.add_goal('21번째')$$, 'too_many_routines');
reset role;

-- 6d. 오늘의 포춘쿠키: one per person per day, drawn on the server, read-only for everyone
select pg_temp.expect((select count(*) from public.fortune_messages where active) >= 50, 'fortune pool has 50+ active messages');
select pg_temp.expect(not exists (select 1 from public.fortune_messages where active and category not in ('quote', 'advice'))
                      and (select min(c) from (select count(*) c from public.fortune_messages where active group by category) x) >= 20, 'active pool: 조언/명언 only, 20+ each');
select pg_temp.as_user('00000000-0000-0000-0000-000000000001');
select pg_temp.expect_error($$select * from public.fortune_messages$$, 'permission denied');
select pg_temp.expect((public.draw_fortune()).profile_id = public.my_profile_id(), 'u1 draws a cookie');
select pg_temp.expect((public.draw_fortune()).id = (select id from public.daily_fortunes where profile_id = public.my_profile_id()), 'drawing again returns the SAME cookie');
select public.draw_fortune() from generate_series(1, 5);
select pg_temp.expect((select count(*) from public.daily_fortunes where profile_id = public.my_profile_id()) = 1, 'repeated draws: still one cookie today');
select pg_temp.expect_error($$insert into public.daily_fortunes (couple_id, profile_id, message_text, category) select couple_id, id, 'x', 'cheer' from public.profiles where slot = 1$$, 'permission denied');
select pg_temp.expect_error($$update public.daily_fortunes set message_text = 'better luck'$$, 'permission denied');
select pg_temp.expect_error($$delete from public.daily_fortunes$$, 'permission denied');
select pg_temp.as_user('00000000-0000-0000-0000-000000000002');
select pg_temp.expect((select count(*) from public.daily_fortunes) = 1, 'partner sees my cookie; their own chance is untouched');
select pg_temp.expect((public.draw_fortune()).profile_id = public.my_profile_id(), 'u2 draws their own cookie');
select pg_temp.expect((select count(distinct message_id) from public.daily_fortunes where fortune_date = public.kst_today()) = 2, 'the two of us got different messages today');
select pg_temp.expect((select bool_and(category in ('quote', 'advice')) from public.daily_fortunes), 'draws come only from 조언/명언');
select pg_temp.as_user('00000000-0000-0000-0000-000000000003');
select pg_temp.expect((select count(*) from public.daily_fortunes) = 0, 'stranger sees no cookies');
select pg_temp.expect_error($$select public.draw_fortune()$$, 'not_member');
reset role;
set role anon;
select pg_temp.expect_error($$select public.draw_fortune()$$, 'permission denied');
reset role;
-- 6e. three draws a day + choosing one (u1 already has draw #1 from draw_fortune above)
select pg_temp.as_user('00000000-0000-0000-0000-000000000001');
select pg_temp.expect((select count(*) from public.fortune_draws where profile_id = public.my_profile_id()) = 1
                      and (select selected_draw_id is not null from public.daily_fortunes where profile_id = public.my_profile_id()), 'first draw is auto-selected');
select pg_temp.expect((public.draw_fortune_more()).draw_number = 2, 'second draw');
select pg_temp.expect((select message_text from public.daily_fortunes where profile_id = public.my_profile_id())
                      = (select message_text from public.fortune_draws where profile_id = public.my_profile_id() and draw_number = 1), 'second draw does not change the selection');
select pg_temp.expect((public.draw_fortune_more()).draw_number = 3, 'third draw');
select pg_temp.expect_error($$select public.draw_fortune_more()$$, 'no_draws_left');
select pg_temp.expect((select count(*) from public.fortune_draws where profile_id = public.my_profile_id()) = 3, 'never more than 3 a day');
select pg_temp.expect((select count(distinct message_text) from public.fortune_draws where profile_id = public.my_profile_id()) = 3, 'three different phrases');
select pg_temp.expect((select bool_and(category in ('quote', 'advice')) from public.fortune_draws where draw_number > 1), 'new draws only 조언/명언');
select pg_temp.expect((public.select_fortune((select id from public.fortune_draws where profile_id = public.my_profile_id() and draw_number = 3))).message_text
                      = (select message_text from public.fortune_draws where profile_id = public.my_profile_id() and draw_number = 3), 'select draw #3');
select pg_temp.expect((public.select_fortune((select id from public.fortune_draws where profile_id = public.my_profile_id() and draw_number = 1))).selected_draw_id
                      = (select id from public.fortune_draws where profile_id = public.my_profile_id() and draw_number = 1), 'change back to draw #1');
select pg_temp.expect((select count(*) from public.fortune_draws where profile_id = public.my_profile_id()) = 3, 'changing the choice costs no draw');
select pg_temp.expect_error($$select public.select_fortune(gen_random_uuid())$$, 'not_your_draw_today');
select pg_temp.expect_error($$insert into public.fortune_draws (daily_fortune_id, couple_id, profile_id, fortune_date, draw_number, message_text, category)
                              select id, couple_id, profile_id, fortune_date, 4, 'x', 'quote' from public.daily_fortunes limit 1$$, 'permission denied');
select pg_temp.expect_error($$delete from public.fortune_draws$$, 'permission denied');
select pg_temp.expect_error($$update public.daily_fortunes set selected_draw_id = null$$, 'permission denied');
select pg_temp.expect_error($$select public._draw_next_fortune(public.my_profile_id(), public.my_couple_id())$$, 'permission denied');
select pg_temp.as_user('00000000-0000-0000-0000-000000000002');
select pg_temp.expect((select count(*) from public.fortune_draws where profile_id <> public.my_profile_id()) = 3, 'partner can see my draws (read-only)');
select pg_temp.expect_error($$select public.select_fortune((select id from public.fortune_draws where profile_id <> public.my_profile_id() and draw_number = 2))$$, 'not_your_draw_today');
select pg_temp.expect((select count(*) from public.fortune_draws where profile_id = public.my_profile_id()) = 1, 'partner''s own count is independent (still 1)');
select pg_temp.expect((public.draw_fortune_more()).draw_number = 2, 'partner draws their own 2nd');
reset role;
-- a draw from an earlier day cannot be selected
update public.fortune_draws set fortune_date = fortune_date - 1 where profile_id = (select id from public.profiles where slot = 1) and draw_number = 2;
select pg_temp.as_user('00000000-0000-0000-0000-000000000001');
select pg_temp.expect_error($$select public.select_fortune((select id from public.fortune_draws where profile_id = public.my_profile_id() and draw_number = 2))$$, 'not_your_draw_today');
reset role;
update public.fortune_draws set fortune_date = fortune_date + 1 where profile_id = (select id from public.profiles where slot = 1) and draw_number = 2;

-- next KST day: yesterday's cookie stays, a new one can be drawn; recent messages are avoided
update public.daily_fortunes set fortune_date = public.kst_today() - 1 where profile_id = (select id from public.profiles where slot = 1);
update public.fortune_draws set fortune_date = public.kst_today() - 1 where profile_id = (select id from public.profiles where slot = 1);
select pg_temp.as_user('00000000-0000-0000-0000-000000000001');
select pg_temp.expect((public.draw_fortune()).fortune_date = public.kst_today(), 'next day: a new cookie');
select pg_temp.expect((select count(*) from public.daily_fortunes where profile_id = public.my_profile_id()) = 2, 'yesterday''s cookie is kept');
select pg_temp.expect((select count(distinct message_id) from public.daily_fortunes where profile_id = public.my_profile_id()) = 2, 'new day: not yesterday''s message again');
select pg_temp.expect((select count(*) from public.fortune_draws where profile_id = public.my_profile_id() and fortune_date = public.kst_today()) = 1, 'new day: 3 new chances (1 used)');
select pg_temp.expect((select count(*) from public.fortune_draws where profile_id = public.my_profile_id() and fortune_date < public.kst_today()) = 3, 'yesterday''s 3 draws kept');
reset role;

-- 6b. 명언 해석: one shared 해석 per 명언, saved separately, today only
reset role;
create table public._m as select content, author_id, last_editor_id, version, updated_at from public.daily_messages where date = public.kst_today();
select pg_temp.expect((select interpretation is null and interpretation_version = 0 from public.daily_messages where date = public.kst_today()), 'new 해석 columns start empty');
select pg_temp.as_user('00000000-0000-0000-0000-000000000002');
select pg_temp.expect((public.save_interpretation('  스스로에게 변명하지 말자  ', 0)).interpretation = '스스로에게 변명하지 말자', 'u2 writes the 해석 (trimmed)');
reset role;
select pg_temp.expect((select (m.content, m.author_id, m.last_editor_id, m.version, m.updated_at) = (o.content, o.author_id, o.last_editor_id, o.version, o.updated_at)
                       from public.daily_messages m, public._m o where m.date = public.kst_today()),
                      'saving the 해석 leaves the 명언 text/author/last editor/version/time unchanged');
select pg_temp.expect((select interpretation_editor_id = (select id from public.profiles where slot = 2) and interpretation_version = 1 and interpretation_updated_at is not null
                       from public.daily_messages where date = public.kst_today()), '해석 editor = u2, 해석 version 1');
select pg_temp.as_user('00000000-0000-0000-0000-000000000001');
select pg_temp.expect_error($$select public.save_interpretation('옛 버전에서 고친 해석', 0)$$, 'conflict');
select pg_temp.expect((select interpretation from public.daily_messages where date = public.kst_today()) = '스스로에게 변명하지 말자', 'stale 해석 edit does not overwrite');
select pg_temp.expect((public.save_interpretation('u1이 고친 해석', 1)).interpretation_version = 2, 'u1 edits the 해석 from the latest version');
select pg_temp.expect_error($$select public.save_interpretation('   ', 2)$$, 'empty');
-- editing only the 명언 keeps the 해석 (text, editor, version)
select pg_temp.expect((public.post_message('명언만 바꿨어', (select version from public.daily_messages where date = public.kst_today()))).interpretation = 'u1이 고친 해석',
                      'editing the 명언 keeps the 해석');
select pg_temp.as_user('00000000-0000-0000-0000-000000000002');
select public.post_message('u2가 바꾼 명언', (select version from public.daily_messages where date = public.kst_today()));
select pg_temp.expect((select last_editor_id = public.my_profile_id() and interpretation_editor_id <> public.my_profile_id() and interpretation_version = 2
                       from public.daily_messages where date = public.kst_today()), '명언 edit by u2: 명언 editor u2, 해석 editor still u1');
select pg_temp.expect_error($$update public.daily_messages set interpretation_editor_id = null$$, 'permission denied');
select pg_temp.expect_error($$update public.daily_messages set interpretation_version = 0$$, 'permission denied');
select pg_temp.expect_error($$update public.daily_messages set interpretation_updated_at = now()$$, 'permission denied');
-- a direct column update still gets server-set metadata
update public.daily_messages set interpretation = '직접 고친 해석' where date = public.kst_today();
select pg_temp.expect((select interpretation_editor_id = public.my_profile_id() and interpretation_version = 3 from public.daily_messages where date = public.kst_today()),
                      'direct 해석 update: editor/version set by the server');
-- past 해석 is read-only for both
update public.daily_messages set interpretation = '과거 해석' where date < public.kst_today();
select pg_temp.as_user('00000000-0000-0000-0000-000000000001');
update public.daily_messages set interpretation = '과거 해석' where date < public.kst_today();
reset role;
select pg_temp.expect(not exists (select 1 from public.daily_messages where date < public.kst_today() and interpretation is not null), 'nobody can write a past day''s 해석');
-- strangers and anon
select pg_temp.as_user('00000000-0000-0000-0000-000000000003');
select pg_temp.expect_error($$select public.save_interpretation('x', 3)$$, 'not_member');
update public.daily_messages set interpretation = 'stranger';
reset role;
select pg_temp.expect((select interpretation from public.daily_messages where date = public.kst_today()) = '직접 고친 해석', 'stranger cannot change the 해석');
set role anon;
select pg_temp.expect_error($$select public.save_interpretation('x', 3)$$, 'permission denied');
reset role;
-- no 명언 today → no 해석
update public.daily_messages set date = date - 1 where date = public.kst_today();
select pg_temp.as_user('00000000-0000-0000-0000-000000000001');
select pg_temp.expect_error($$select public.save_interpretation('명언 없이', 0)$$, 'no_message');
reset role;
update public.daily_messages set date = date + 1 where date = public.kst_today() - 1;
drop table public._m;

-- 6c. 한줄평 이모티콘 반응: partner only, finished routine + written 한줄평, today only
create or replace function pg_temp.goal_of(p_slot int) returns uuid language sql security definer as $f$
  select g.id from public.goals g join public.profiles p on p.id = g.owner_id
  where p.slot = p_slot and g.active order by g.sort_order, g.created_at limit 1 $f$;
select pg_temp.as_user('00000000-0000-0000-0000-000000000002');
select pg_temp.expect_error($$select public.set_reaction(pg_temp.goal_of(1), public.kst_today(), '❤️')$$, 'note_not_ready');
select pg_temp.as_user('00000000-0000-0000-0000-000000000001');
select public.set_check(pg_temp.goal_of(1), true);
select pg_temp.as_user('00000000-0000-0000-0000-000000000002');
select pg_temp.expect_error($$select public.set_reaction(pg_temp.goal_of(1), public.kst_today(), '❤️')$$, 'note_not_ready');
select pg_temp.as_user('00000000-0000-0000-0000-000000000001');
select public.save_goal_note(pg_temp.goal_of(1), '푸시업 10개 성공!');
select pg_temp.expect_error($$select public.set_reaction(pg_temp.goal_of(1), public.kst_today(), '❤️')$$, 'own_note');
select pg_temp.as_user('00000000-0000-0000-0000-000000000002');
select pg_temp.expect((public.set_reaction(pg_temp.goal_of(1), public.kst_today(), '❤️')).emoji = '❤️', 'u2 reacts ❤️ to u1''s finished 한줄평');
select public.set_reaction(pg_temp.goal_of(1), public.kst_today(), '❤️');
select pg_temp.expect((select count(*) from public.routine_reactions) = 1, 'same request twice → still one reaction');
select pg_temp.expect((public.set_reaction(pg_temp.goal_of(1), public.kst_today(), '👏')).emoji = '👏', 'another emoji replaces it');
select pg_temp.expect((select count(*) = 1 and min(emoji) = '👏' from public.routine_reactions), 'one active reaction per person per 한줄평');
select pg_temp.expect_error($$select public.set_reaction(pg_temp.goal_of(1), public.kst_today(), '😀')$$, 'bad_emoji');
select pg_temp.expect(public.set_reaction(pg_temp.goal_of(1), public.kst_today(), null) is null, 'NULL = cancel');
select pg_temp.expect((select count(*) from public.routine_reactions) = 0, 'cancel removes my reaction');
select public.set_reaction(pg_temp.goal_of(1), public.kst_today(), '🔥');
select pg_temp.expect_error($$select public.set_reaction(pg_temp.goal_of(1), public.kst_today() - 1, '❤️')$$, 'read_only_day');
select pg_temp.expect_error($$select public.set_reaction(pg_temp.goal_of(2), public.kst_today(), '❤️')$$, 'own_note');
select pg_temp.expect_error($$select public.set_reaction(gen_random_uuid(), public.kst_today(), '❤️')$$, 'not_found');
select pg_temp.expect_error($$insert into public.routine_reactions (couple_id, goal_id, note_owner_id, date, reactor_id, emoji) select couple_id, pg_temp.goal_of(1), id, public.kst_today(), public.my_profile_id(), '❤️' from public.profiles where slot = 1$$, 'permission denied');
select pg_temp.expect_error($$update public.routine_reactions set emoji = '❤️'$$, 'permission denied');
select pg_temp.expect_error($$delete from public.routine_reactions$$, 'permission denied');
select pg_temp.as_user('00000000-0000-0000-0000-000000000001');
select pg_temp.expect((select emoji from public.routine_reactions) = '🔥', 'the 한줄평 writer sees the reaction');
select pg_temp.expect((select content from public.daily_notes where goal_id = pg_temp.goal_of(1) and date = public.kst_today()) = '푸시업 10개 성공!', 'reacting never changes the 한줄평');
select pg_temp.expect_error($$update public.routine_reactions set emoji = '❤️'$$, 'permission denied');
select pg_temp.expect_error($$delete from public.routine_reactions$$, 'permission denied');
-- clearing the 한줄평 / un-checking keeps the stored reaction (the app just hides it)
select public.save_goal_note(pg_temp.goal_of(1), '');
select public.set_check(pg_temp.goal_of(1), false);
select pg_temp.expect((select count(*) from public.routine_reactions) = 1, 'reaction kept after the 한줄평 is cleared / un-checked');
select pg_temp.as_user('00000000-0000-0000-0000-000000000002');
select pg_temp.expect_error($$select public.set_reaction(pg_temp.goal_of(1), public.kst_today(), '❤️')$$, 'note_not_ready');
select pg_temp.as_user('00000000-0000-0000-0000-000000000001');
select public.set_check(pg_temp.goal_of(1), true);
select public.save_goal_note(pg_temp.goal_of(1), '다시 썼어');
select pg_temp.as_user('00000000-0000-0000-0000-000000000003');
select pg_temp.expect((select count(*) from public.routine_reactions) = 0, 'stranger sees no reactions');
select pg_temp.expect_error($$select public.set_reaction(pg_temp.goal_of(1), public.kst_today(), '❤️')$$, 'not_member');
reset role;
set role anon;
select pg_temp.expect_error($$select public.set_reaction(pg_temp.goal_of(1), public.kst_today(), '❤️')$$, 'permission denied');
select pg_temp.expect_error($$select * from public.routine_reactions$$, 'permission denied');
reset role;
select pg_temp.expect_error($$insert into public.routine_reactions (couple_id, goal_id, note_owner_id, date, reactor_id, emoji) select couple_id, pg_temp.goal_of(1), id, public.kst_today(), id, '❤️' from public.profiles where slot = 1$$, 'check constraint');
select pg_temp.expect(exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'routine_reactions'), 'reactions are in realtime');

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
