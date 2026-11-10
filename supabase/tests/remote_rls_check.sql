-- =====================================================================
-- RLS behaviour check that is SAFE to run on the real project.
--
--   npx supabase db query --remote -f supabase/tests/remote_rls_check.sql
--
-- Everything runs inside ONE DO block that always finishes by raising an
-- exception, so Postgres rolls back every row it created (fake users,
-- profiles, messages…). The exception text is the test report:
--   "ALL PASSED (rolled back) …"  → good
--   "FAIL: …"                      → a policy is wrong
--   "SKIP: …"                      → real people already joined; not run
-- =====================================================================
do $test$
declare
  u1 uuid := gen_random_uuid();  -- couple member 1
  u2 uuid := gen_random_uuid();  -- couple member 2
  u3 uuid := gen_random_uuid();  -- stranger with a valid anonymous session
  u4 uuid := gen_random_uuid();  -- member 1's new phone (recovery)
  report text[] := '{}';
  n int;
begin
  if exists (select 1 from public.profiles) then
    raise exception 'SKIP: real profiles already exist — this check is only for an empty project.';
  end if;

  insert into auth.users (id, aud, role, is_anonymous)
  values (u1, 'authenticated', 'authenticated', true), (u2, 'authenticated', 'authenticated', true),
         (u3, 'authenticated', 'authenticated', true), (u4, 'authenticated', 'authenticated', true);

  ---------------------------------------------------------------- gate (server only)
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  begin
    perform public.gate_join(u1, 'x', 'green', 'h');
    raise exception 'FAIL: browser session could call gate_join';
  exception when insufficient_privilege then report := array_append(report, 'PASS browser cannot call gate_join');
  end;
  perform set_config('role', 'service_role', true);
  perform public.gate_join(u1, '테스트1', 'green', 'test-hash-1');
  perform public.gate_join(u2, '테스트2', 'sky', 'test-hash-2');
  begin
    perform public.gate_join(u3, '침입자', 'pink', 'test-hash-3');
    raise exception 'FAIL: third person could join';
  exception when others then
    if sqlerrm not like '%couple_full%' then raise; end if;
    report := array_append(report, 'PASS third person blocked (couple_full)');
  end;

  ---------------------------------------------------------------- no session at all
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '', true);
  begin
    perform 1 from public.profiles;
    raise exception 'FAIL: anon (no session) could read profiles';
  exception when insufficient_privilege then report := array_append(report, 'PASS no-session visitor cannot read anything');
  end;

  ---------------------------------------------------------------- anonymous stranger
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', u3, 'role', 'authenticated')::text, true);
  select (select count(*) from public.profiles) + (select count(*) from public.goals)
       + (select count(*) from public.daily_messages) + (select count(*) from public.daily_checks)
       + (select count(*) from public.daily_notes) into n;
  if n <> 0 then raise exception 'FAIL: anonymous stranger sees % rows', n; end if;
  report := array_append(report, 'PASS anonymous stranger sees 0 rows');
  begin
    perform public.post_message('hi');
    raise exception 'FAIL: stranger could post';
  exception when insufficient_privilege then report := array_append(report, 'PASS stranger cannot post a message');
  end;
  begin
    perform 1 from private.recovery_codes;
    raise exception 'FAIL: recovery codes readable';
  exception when insufficient_privilege then report := array_append(report, 'PASS recovery codes are hidden');
  end;

  ---------------------------------------------------------------- member 1 writes
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  perform public.post_message('첫 한마디');
  perform public.save_note('푸시업 3개!');
  perform public.set_check((select id from public.goals where owner_id = public.my_profile_id()), true);
  perform public.set_check((select id from public.goals where owner_id = public.my_profile_id()), true);
  if (select count(*) from public.daily_checks) <> 1 then raise exception 'FAIL: duplicate check rows'; end if;
  report := array_append(report, 'PASS member writes message + check (no duplicates)');

  ---------------------------------------------------------------- member 2 tries to tamper
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  if (select count(*) from public.daily_messages) <> 1 then raise exception 'FAIL: partner cannot read message'; end if;
  report := array_append(report, 'PASS partner can read the message');
  begin
    perform public.post_message('두 번째', 0);
    raise exception 'FAIL: second message on the same day';
  exception when others then
    if sqlerrm not like '%conflict%' then raise; end if;
    report := array_append(report, 'PASS only one 명언 per day');
  end;
  perform public.post_message('함께 고친 명언', 1);
  if (select content from public.daily_messages) <> '함께 고친 명언' then raise exception 'FAIL: partner cannot co-edit today''s 명언'; end if;
  report := array_append(report, 'PASS partner can co-edit today''s 명언');
  update public.daily_checks set completed = false;
  update public.daily_notes set content = 'hacked';
  delete from public.daily_notes;
  update public.profiles set nickname = '해킹' where slot = 1;
  update public.goals set title = '해킹' where owner_id <> public.my_profile_id();
  begin
    delete from public.daily_messages;
    raise exception 'FAIL: delete allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.set_check((select id from public.goals where owner_id <> public.my_profile_id()), false);
    raise exception 'FAIL: partner toggled other person''s goal';
  exception when insufficient_privilege then null;
  end;
  perform set_config('role', 'service_role', true);
  if (select content from public.daily_messages) <> '함께 고친 명언'
     or not (select completed from public.daily_checks)
     or (select nickname from public.profiles where slot = 1) <> '테스트1'
     or (select content from public.daily_notes) is distinct from '푸시업 3개!'
     or exists (select 1 from public.goals where title = '해킹') then
    raise exception 'FAIL: partner modified the other person''s data';
  end if;
  report := array_append(report, 'PASS partner cannot delete the 명언 or edit the other person''s check, note, profile or goal');

  ---------------------------------------------------------------- recovery
  perform public.gate_recover(u4, 'test-hash-1', 'test-hash-1b');
  begin
    perform public.gate_recover(u3, 'test-hash-1', 'x');
    raise exception 'FAIL: used recovery code worked twice';
  exception when others then
    if sqlerrm not like '%invalid_code%' then raise; end if;
  end;
  report := array_append(report, 'PASS recovery code works once, then rotates');

  perform set_config('role', 'none', true);
  raise exception E'ALL PASSED (rolled back — nothing was saved)\n%', array_to_string(report, E'\n');
end
$test$;
