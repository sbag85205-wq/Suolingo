-- =====================================================================
-- 포춘쿠키 메시지 정리: 조언 · 명언 중심
--
-- Data safety
--   * Nothing is deleted. Messages that are no longer used are only set
--     active = false (they stay for history and can be re-enabled).
--   * Results already drawn (daily_fortunes) are untouched — they keep their
--     own text and category, including the old 'cheer' ones.
--
-- Tone: short, clear sentences. 조언 = polite advice ("~해 보세요", "~입니다").
--       명언 = Korean proverbs, universal sayings, or lines written for Suolingo
--              (no quotes attributed to famous people).
-- =====================================================================

create temporary table _pool (category text, text text);

insert into _pool (category, text) values
  -- 명언 (28)
  ('quote', '천 리 길도 한 걸음부터.'),
  ('quote', '시작이 반이다.'),
  ('quote', '가는 말이 고와야 오는 말이 곱다.'),
  ('quote', '티끌 모아 태산.'),
  ('quote', '낙숫물이 댓돌을 뚫는다.'),
  ('quote', '고생 끝에 낙이 온다.'),
  ('quote', '급할수록 돌아가라.'),
  ('quote', '백지장도 맞들면 낫다.'),
  ('quote', '웃으면 복이 온다.'),
  ('quote', '말 한마디로 천 냥 빚을 갚는다.'),
  ('quote', '돌다리도 두들겨 보고 건너라.'),
  ('quote', '쇠뿔도 단김에 빼라.'),
  ('quote', '비 온 뒤에 땅이 굳는다.'),
  ('quote', '하늘이 무너져도 솟아날 구멍이 있다.'),
  ('quote', '열 번 찍어 안 넘어가는 나무 없다.'),
  ('quote', '구슬이 서 말이라도 꿰어야 보배.'),
  ('quote', '우물을 파도 한 우물을 파라.'),
  ('quote', '아는 길도 물어 가라.'),
  ('quote', '가랑비에 옷 젖는 줄 모른다.'),
  ('quote', '작은 습관이 큰 변화를 만든다.'),
  ('quote', '꾸준함은 재능을 이긴다.'),
  ('quote', '오늘의 작은 노력이 내일의 큰 힘이 된다.'),
  ('quote', '완벽보다 완료가 낫다.'),
  ('quote', '느려도 멈추지 않으면 끝내 도착한다.'),
  ('quote', '좋은 습관은 조용히 인생을 바꾼다.'),
  ('quote', '잘 쉬는 것도 실력이다.'),
  ('quote', '함께 걷는 길은 멀지 않다.'),
  ('quote', '행복은 멀리 있지 않고 오늘 안에 있다.'),
  -- 조언 (32)
  ('advice', '오늘 가장 좋았던 순간을 서로 이야기해 보세요.'),
  ('advice', '서먹한 일은 털어버리고 관계를 개선해야 할 시점입니다.'),
  ('advice', '오늘은 미뤄 둔 작은 일 하나를 먼저 끝내 보세요.'),
  ('advice', '지금 필요한 건 완벽함보다 꾸준함입니다.'),
  ('advice', '잠깐 쉬어 가는 것도 앞으로 나아가는 방법입니다.'),
  ('advice', '할 일을 세 가지로 줄이면 하루가 가벼워집니다.'),
  ('advice', '고마운 마음은 오늘 바로 말로 전해 보세요.'),
  ('advice', '오늘은 평소보다 10분 일찍 잠자리에 들어 보세요.'),
  ('advice', '물 한 잔과 가벼운 스트레칭으로 하루를 정돈해 보세요.'),
  ('advice', '비교는 내려놓고 어제의 나와만 견주어 보세요.'),
  ('advice', '망설이던 연락이 있다면 오늘 먼저 해 보세요.'),
  ('advice', '작게 시작하면 끝까지 갈 수 있습니다.'),
  ('advice', '오늘은 상대의 이야기를 끝까지 들어 주는 날입니다.'),
  ('advice', '계획이 막히면 가장 쉬운 일부터 시작해 보세요.'),
  ('advice', '휴대폰을 내려놓고 10분만 걸어 보세요.'),
  ('advice', '책상 위를 정리하면 생각도 함께 정리됩니다.'),
  ('advice', '오늘 잘한 일 하나를 스스로 칭찬해 주세요.'),
  ('advice', '서두르기보다 정확하게 하는 것이 결국 빠릅니다.'),
  ('advice', '모르는 것은 바로 물어보는 것이 가장 빠른 길입니다.'),
  ('advice', '오늘은 새로운 것을 하나 배워 보기 좋은 날입니다.'),
  ('advice', '피곤하다면 오늘은 푹 쉬는 것이 정답입니다.'),
  ('advice', '작은 약속부터 지키면 신뢰가 쌓입니다.'),
  ('advice', '상대의 노력을 알아봐 주면 관계가 단단해집니다.'),
  ('advice', '오늘의 기분을 솔직하게 나눠 보세요.'),
  ('advice', '오래 미룬 정리를 끝내기 좋은 날입니다.'),
  ('advice', '맛있는 한 끼로 스스로에게 작은 상을 주세요.'),
  ('advice', '오늘은 칭찬 한마디를 아끼지 마세요.'),
  ('advice', '결과보다 오늘 해낸 과정을 기억하세요.'),
  ('advice', '목표가 멀게 느껴지면 오늘 할 몫만 생각하세요.'),
  ('advice', '내일의 나를 위해 오늘 한 가지만 준비해 두세요.'),
  ('advice', '웃는 얼굴이 생각보다 많은 문을 엽니다.'),
  ('advice', '함께 세운 계획은 혼자 세운 계획보다 오래 갑니다.');

-- add new lines / re-activate kept ones
insert into public.fortune_messages (category, text)
select category, text from _pool
on conflict (text) do update set active = true, category = excluded.category;

-- retire everything else (kept in the table, just not drawn any more)
update public.fortune_messages set active = false
where active and text not in (select text from _pool);

drop table _pool;

-- Draw only from 조언 / 명언 (random category first, same fairness rules as before).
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

  v_cat := (array['quote', 'advice'])[1 + floor(random() * 2)::int];

  select m.id, m.text, m.category into v_msg
  from public.fortune_messages m
  where m.active and m.category in ('quote', 'advice')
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

  if v_row.id is null then
    select * into v_row from public.daily_fortunes where profile_id = v_me and fortune_date = public.kst_today();
  end if;
  return v_row;
end $$;

revoke execute on function public.draw_fortune() from public, anon;
grant execute on function public.draw_fortune() to authenticated;
