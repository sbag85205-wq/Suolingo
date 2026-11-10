-- =====================================================================
-- 1) 오늘의 명언: both people can edit today's one shared 명언
-- 2) 오늘의 포춘쿠키: one fortune cookie per person per KST day
--
-- Data safety: no row is deleted, no column dropped. Existing 명언 rows get
-- last_editor_id = author_id and version = 1.
-- =====================================================================

-- ------------------------------------------------------------ 1. 명언
alter table public.daily_messages
  add column last_editor_id uuid references public.profiles (id) on delete set null,
  add column version integer not null default 1;

update public.daily_messages set last_editor_id = author_id where last_editor_id is null;

-- Who edited last + version bump are set by the server, never by the client.
create or replace function public.daily_messages_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.last_editor_id := coalesce(public.my_profile_id(), new.last_editor_id, new.author_id);
  if tg_op = 'UPDATE' then
    new.author_id := old.author_id;          -- first author never changes
    new.version := old.version + 1;
  else
    new.version := 1;
  end if;
  return new;
end $$;

create trigger daily_messages_before_write before insert or update on public.daily_messages
  for each row execute function public.daily_messages_before_write();

-- Edit permission: either member of the couple, today's 명언 only (was: author only).
drop policy "messages: edit my message, today only" on public.daily_messages;
create policy "messages: either of us edits today's" on public.daily_messages
  for update to authenticated
  using (couple_id = public.my_couple_id() and date = public.kst_today())
  with check (couple_id = public.my_couple_id() and date = public.kst_today());

-- Write or edit today's 명언.
--   p_expected_version = version the editor started from (0 = "there was none").
--   If someone saved in between, nothing is overwritten and 'conflict' is raised,
--   so the app can show the newer text and let the person re-apply their edit.
--   NULL (the previously deployed app) = old behaviour: write, or edit if allowed.
drop function public.post_message(text);
create function public.post_message(p_content text, p_expected_version integer default null)
returns public.daily_messages
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_row public.daily_messages;
begin
  if public.my_profile_id() is null then
    raise exception 'not_member' using errcode = '42501';
  end if;

  if p_expected_version is null then
    insert into public.daily_messages (couple_id, author_id, content)
    values (public.my_couple_id(), public.my_profile_id(), btrim(p_content))
    on conflict (couple_id, date) do update set content = excluded.content
    returning * into v_row;
  elsif p_expected_version = 0 then
    insert into public.daily_messages (couple_id, author_id, content)
    values (public.my_couple_id(), public.my_profile_id(), btrim(p_content))
    on conflict (couple_id, date) do nothing
    returning * into v_row;
  else
    update public.daily_messages
    set content = btrim(p_content)
    where couple_id = public.my_couple_id() and date = public.kst_today() and version = p_expected_version
    returning * into v_row;
  end if;

  if v_row.id is null then
    raise exception 'conflict' using errcode = 'P0001',
      hint = 'Today''s 명언 was changed by the other person; reload and try again.';
  end if;
  return v_row;
end $$;

revoke execute on function public.post_message(text, integer), public.daily_messages_before_write() from public, anon;
grant execute on function public.post_message(text, integer) to authenticated;

-- ------------------------------------------------------- 2. 포춘쿠키
-- Message pool. Edit in Supabase → Table Editor → fortune_messages
-- (add rows, or set active = false to retire one). Past results keep their text.
create table public.fortune_messages (
  id         integer generated always as identity primary key,
  category   text not null check (category in ('cheer', 'quote', 'advice')),
  text       text not null unique check (char_length(btrim(text)) between 4 and 80),
  active     boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.fortune_messages enable row level security;   -- no policies: only the draw function reads it
revoke all on public.fortune_messages from anon, authenticated;

create table public.daily_fortunes (
  id           uuid primary key default gen_random_uuid(),
  couple_id    uuid not null references public.couples (id) on delete cascade,
  profile_id   uuid not null references public.profiles (id) on delete cascade,
  fortune_date date not null default public.kst_today(),
  message_id   integer references public.fortune_messages (id) on delete set null,
  message_text text not null,                    -- snapshot: stays even if the pool changes
  category     text not null check (category in ('cheer', 'quote', 'advice')),
  created_at   timestamptz not null default now(),
  unique (profile_id, fortune_date)              -- one cookie per person per day
);
create index daily_fortunes_couple_date_idx on public.daily_fortunes (couple_id, fortune_date);

alter table public.daily_fortunes enable row level security;
revoke all on public.daily_fortunes from anon, authenticated;
grant select on public.daily_fortunes to authenticated;   -- no insert/update/delete for clients

create policy "fortunes: read both" on public.daily_fortunes
  for select to authenticated using (couple_id = public.my_couple_id());

-- Draw today's cookie (server-side). Idempotent: a second call — from a double tap
-- or another device — returns the same cookie. Picks a random category, avoids the
-- partner's cookie today and my last 30 days' cookies when possible.
create or replace function public.draw_fortune()
returns public.daily_fortunes
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me      uuid := public.my_profile_id();
  v_couple  uuid := public.my_couple_id();
  v_row     public.daily_fortunes;
  v_msg     record;
  v_cat     text;
begin
  if v_me is null then
    raise exception 'not_member' using errcode = '42501';
  end if;

  select * into v_row from public.daily_fortunes where profile_id = v_me and fortune_date = public.kst_today();
  if found then
    return v_row;
  end if;

  v_cat := (array['cheer', 'quote', 'advice'])[1 + floor(random() * 3)::int];

  select m.id, m.text, m.category into v_msg
  from public.fortune_messages m
  where m.active
  order by
    (m.id in (select f.message_id from public.daily_fortunes f
              where f.couple_id = v_couple and f.fortune_date = public.kst_today() and f.message_id is not null)),
    (m.id in (select f.message_id from public.daily_fortunes f
              where f.profile_id = v_me and f.fortune_date > public.kst_today() - 30 and f.message_id is not null)),
    (m.category <> v_cat),
    random()
  limit 1;

  if v_msg.id is null then
    raise exception 'no_fortunes' using errcode = 'P0001';
  end if;

  insert into public.daily_fortunes (couple_id, profile_id, message_id, message_text, category)
  values (v_couple, v_me, v_msg.id, v_msg.text, v_msg.category)
  on conflict (profile_id, fortune_date) do nothing
  returning * into v_row;

  if v_row.id is null then  -- the other device won the race: return its cookie
    select * into v_row from public.daily_fortunes where profile_id = v_me and fortune_date = public.kst_today();
  end if;
  return v_row;
end $$;

revoke execute on function public.draw_fortune() from public, anon;
grant execute on function public.draw_fortune() to authenticated;

alter publication supabase_realtime add table public.daily_fortunes;

-- Message pool: 25 cheer · 21 quote · 24 advice (all written for Suolingo,
-- plus well-known Korean proverbs — no attributed quotes).
insert into public.fortune_messages (category, text) values
  ('cheer', '오늘도 네가 생각하는 것보다 잘하고 있어!'),
  ('cheer', '작은 노력도 결국 큰 변화를 만들 거야.'),
  ('cheer', '너의 속도로 가도 괜찮아.'),
  ('cheer', '오늘의 작은 성공을 축하해!'),
  ('cheer', '어제의 너보다 오늘의 네가 조금 더 멋져.'),
  ('cheer', '지금까지 해 온 것만으로도 충분히 대단해.'),
  ('cheer', '오늘 하루도 버텨 낸 너, 정말 수고했어.'),
  ('cheer', '너는 생각보다 훨씬 단단한 사람이야.'),
  ('cheer', '오늘은 좋은 일이 하나쯤 꼭 생길 거야!'),
  ('cheer', '네 웃음이 오늘 누군가의 하루를 밝혀 줄 거야.'),
  ('cheer', '천천히 해도 돼. 멈추지만 않으면 돼.'),
  ('cheer', '조금 서툴러도 괜찮아. 다 배우는 중이야.'),
  ('cheer', '오늘의 너를 응원하는 사람이 바로 옆에 있어.'),
  ('cheer', '한 번 더 해 보는 너, 그게 진짜 멋진 거야.'),
  ('cheer', '오늘 체크 하나만 해도 대성공이야!'),
  ('cheer', '너는 이미 잘 해내고 있어. 조금만 더 믿어 봐.'),
  ('cheer', '힘든 날도 지나고 나면 좋은 이야기가 될 거야.'),
  ('cheer', '오늘의 노력은 어디로도 사라지지 않아.'),
  ('cheer', '네가 하는 일에는 다 이유가 있어. 잘하고 있어!'),
  ('cheer', '오늘도 수고한 너에게 박수 짝짝짝!'),
  ('cheer', '실수해도 괜찮아. 다시 하면 되니까.'),
  ('cheer', '너의 꾸준함이 정말 멋져.'),
  ('cheer', '오늘은 너 자신을 조금 더 칭찬해 줘.'),
  ('cheer', '작게 시작한 것이 언젠가 큰 자랑이 될 거야.'),
  ('cheer', '둘이 함께라서 오늘도 든든해!'),
  ('quote', '천 리 길도 한 걸음부터.'),
  ('quote', '시작이 반이다.'),
  ('quote', '티끌 모아 태산.'),
  ('quote', '낙숫물이 댓돌을 뚫는다.'),
  ('quote', '고생 끝에 낙이 온다.'),
  ('quote', '급할수록 돌아가라.'),
  ('quote', '백지장도 맞들면 낫다.'),
  ('quote', '웃으면 복이 온다.'),
  ('quote', '꾸준함은 작은 행동에서 시작돼.'),
  ('quote', '어제보다 한 걸음 나아간 오늘이면 충분해.'),
  ('quote', '느려도 멈추지 않으면 결국 닿게 돼.'),
  ('quote', '오늘 심은 작은 씨앗이 내일의 나무가 돼.'),
  ('quote', '완벽한 하루보다 꾸준한 하루가 더 멀리 가.'),
  ('quote', '비가 온 뒤에 땅이 더 단단해지는 법이야.'),
  ('quote', '좋은 습관은 조용히 인생을 바꿔.'),
  ('quote', '작은 친절은 생각보다 오래 기억돼.'),
  ('quote', '쉬어 가는 것도 길의 일부야.'),
  ('quote', '함께 걷는 길은 덜 멀게 느껴져.'),
  ('quote', '오늘의 한 줄이 쌓여 나만의 책이 돼.'),
  ('quote', '하루하루가 모여 우리가 돼.'),
  ('quote', '마음이 가는 곳에 시간이 가고, 시간이 가는 곳에 변화가 생겨.'),
  ('advice', '오늘은 미뤄 둔 작은 일 하나부터 시작해 봐.'),
  ('advice', '잠깐 쉬는 것도 앞으로 나아가는 방법이야.'),
  ('advice', '완벽하게 하려고 하기보다 일단 시작해 봐.'),
  ('advice', '오늘은 소중한 사람에게 따뜻한 말을 건네 봐.'),
  ('advice', '물 한 잔 마시고 기지개 한 번 켜 봐.'),
  ('advice', '오늘은 5분만 일찍 잠자리에 들어 봐.'),
  ('advice', '좋아하는 노래 한 곡 들으며 쉬어 가.'),
  ('advice', '하늘 한 번 올려다보고 크게 숨 쉬어 봐.'),
  ('advice', '오늘 고마웠던 일 하나를 떠올려 봐.'),
  ('advice', '할 일을 딱 세 개만 골라 보는 건 어때?'),
  ('advice', '잘한 일 하나를 스스로 칭찬해 줘.'),
  ('advice', '오늘은 맛있는 걸로 나에게 작은 상을 줘.'),
  ('advice', '휴대폰은 잠깐 내려놓고 10분만 걸어 봐.'),
  ('advice', '오늘 하루 중 가장 좋았던 순간을 서로 이야기해 봐.'),
  ('advice', '책상 위를 조금만 정리해 봐. 마음도 정리될 거야.'),
  ('advice', '오늘은 평소보다 한 번 더 웃어 봐.'),
  ('advice', '힘들면 힘들다고 말해도 괜찮아.'),
  ('advice', '목표가 멀게 느껴지면 오늘 할 몫만 생각해 봐.'),
  ('advice', '오늘의 기분을 한 단어로 적어 봐.'),
  ('advice', '스트레칭 1분! 몸이 고마워할 거야.'),
  ('advice', '서로에게 오늘 응원 한마디씩 보내 봐.'),
  ('advice', '모르는 건 물어보는 게 제일 빠른 길이야.'),
  ('advice', '오늘은 비교하지 말고 나만 바라봐.'),
  ('advice', '잠들기 전에 내일의 나에게 한마디 남겨 봐.');
