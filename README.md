# 수오링고 🦖

> 우리 둘의 작은 하루 — 두 사람만 쓰는 루틴 공유 웹사이트

- **오늘의 명언**: 하루에 하나, 먼저 쓴 사람의 글이 그날의 명언이 돼요. 같은 날에는 쓴 사람만 고칠 수 있어요.
- **Weekly Goal**: 두 사람의 목표와 이번 주(월~일, 한국 시간) 7개의 동그라미. 완료한 날은 각자 색으로 채워져요.
- **루틴 한줄평**: 체크와 별개로 매일 한 줄(300자) 기록. 본인만 쓰고 상대는 읽기만 해요. 동그라미를 누르면 그날의 한줄평이 보여요.
- **오늘의 목표 체크**: 각자 자기 목표만 체크하고, 상대 화면에도 실시간으로 반영돼요. 둘 다 완료하면 "오늘도 둘 다 성공! 💚"
- **기록**: 월별 캘린더에서 날짜별 명언과 목표 완료 기록을 볼 수 있어요.
- **로그인 없음**: 처음 한 번만 별명, 캐릭터, 기념일 질문을 입력하면 이후에는 같은 브라우저에서 자동으로 들어와요.

React + Vite + TypeScript · Supabase(Postgres, Anonymous Auth, Realtime, Edge Functions) · Vercel. 모두 무료 요금제로 동작해요.

---

## 폴더 구조

```
suolingo/
├─ image/야호/                 ← 원본 손그림 (절대 수정하지 않음)
├─ public/
│  ├─ characters/
│  │  ├─ original.png          ← 메인 캐릭터 (원본 '신나!' 그림의 복사본)
│  │  ├─ expressions/          ← 감정별 원본 26장 복사본 + manifest.json (이모티콘 확장용)
│  │  └─ avatars/              ← 프로필 캐릭터 6종 (green, pink, sky, yellow, lavender, lime)
│  ├─ icon-192.png, icon-512.png, apple-touch-icon.png, manifest.webmanifest
├─ scripts/build_characters.py ← 원본 → expressions/avatars/아이콘 생성 스크립트
├─ src/
│  ├─ config.ts                ← 사이트 이름·문구·캐릭터 목록 (이름 바꿀 땐 여기)
│  ├─ lib/                     ← supabase 클라이언트, KST 날짜, 실시간 갱신, API
│  ├─ components/              ← Avatar, Mascot, MessageBubble, GoalCard, BottomNav …
│  └─ screens/                 ← Welcome, Setup, Recover, CodeNotice, Home, Records, Profile
├─ supabase/
│  ├─ migrations/              ← …_init.sql(전체 스키마), …_daily_notes.sql(루틴 한줄평)
│  ├─ functions/gate/index.ts  ← 기념일 검증·프로필 생성·복구 코드 (Edge Function)
│  ├─ tests/                   ← DB 보안 테스트
│  └─ config.toml
├─ .env.example
└─ vercel.json
```

### 캐릭터 이미지

| 경로 | 내용 |
|---|---|
| `image/야호/*.png` | 직접 그린 원본. 스크립트는 읽기만 해요. |
| `public/characters/original.png` | 시작 화면·홈 상단 마스코트. 원본 `_16`(신나!)과 바이트 단위로 같아요. |
| `public/characters/expressions/{id}.png` | 원본 26장을 감정 이름으로 복사했어요 (`love`, `sad`, `hmph`, `sleepy` …). 대응표는 `manifest.json`에 있어요. |
| `public/characters/avatars/{color}.png` | 원본 그림에서 캐릭터만 잘라 내고(말풍선 제거) 초록 선 색만 바꾼 버전이에요. |

아바타 6종은 서로 다른 원본 그림(신나·사랑해·룰루·웅냠냠·……·예이)을 바탕으로 해서 표정과 자세가 조금씩 달라요. **새로 그린 그림은 없어요.** 모두 원본 픽셀을 자르고 색만 바꾼 결과예요. 그림을 바꾸거나 추가하려면 `image/야호`에 넣은 뒤 아래 명령을 실행해요.

```bash
pip install pillow && python scripts/build_characters.py
```

원본은 흰 종이 배경이라서, 화면에서는 CSS `mix-blend-mode: multiply`로 배경에 자연스럽게 녹였어요.

---

## 1. Supabase 설정 (한 번만)

1. <https://supabase.com>에서 무료 프로젝트를 만들어요 (Region: Northeast Asia (Seoul) 추천).
2. **Authentication → Sign In / Providers → Anonymous sign-ins**를 켜요.
3. 마이그레이션 적용 (CLI 권장 — 이미 적용된 파일은 건너뛰어요):
   ```bash
   npx supabase login --no-browser
   npx supabase link --project-ref <ref>
   npx supabase migration list --remote      # 원격에 적용된 것 확인
   npx supabase db push --remote --dry-run   # 미리보기
   npx supabase db push --remote             # 적용
   ```
   SQL Editor를 쓴다면 `supabase/migrations/`의 파일을 **이름 순서대로** 한 번씩만 실행해요.
4. 적용 확인 (운영 DB에서도 안전 — 읽기 전용 / 전부 롤백):
   ```bash
   npx supabase db query --remote --read-only -f supabase/tests/remote_structure_check.sql
   npx supabase db query --remote -f supabase/tests/remote_rls_check.sql   # "ALL PASSED (rolled back…)" 가 정상
   ```
5. Edge Function을 배포하고 기념일을 비밀값으로 저장해요 (코드나 GitHub에는 절대 넣지 않아요).
   ```bash
   npx supabase login
   npx supabase link --project-ref <프로젝트 ref>
   read -rsp '처음 사귄 날짜(YYYY-MM-DD): ' A; echo; npx supabase secrets set COUPLE_ANNIVERSARY="$A"; unset A   # 화면·history에 안 남게
   npx supabase functions deploy gate --no-verify-jwt
   ```
   `--no-verify-jwt`를 붙이는 이유: 함수 안에서 `auth.getUser()`로 세션을 직접 검증하기 때문이에요.
6. **Project Settings → API**에서 `Project URL`과 `anon`(또는 publishable) 키를 복사해 둬요.
   - `service_role` / secret 키는 **프론트엔드나 Vercel 환경변수에 절대 넣지 마세요.** Edge Function에는 Supabase가 자동으로 넣어 줘요.

## 2. 로컬 실행

```bash
npm install
cp .env.example .env.local      # VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY 입력
npm run dev                     # http://localhost:5173
```

원격(교육) 서버에서 띄워서 내 PC 브라우저로 볼 때:
```bash
npm run dev -- --host 0.0.0.0 --port 3033 --strictPort
```
VS Code(Remote-SSH)라면 **PORTS** 탭 → *Forward a Port* → `3033` → 내 PC에서 `http://localhost:3033`.
VS Code가 포트를 자동 감지하면 따로 추가하지 않아도 돼요.

## 3. GitHub + Vercel 배포

```bash
git remote add origin https://github.com/<계정>/suolingo.git   # 비공개(Private) 저장소
git push -u origin main
```

1. <https://vercel.com> → **Add New → Project** → 방금 만든 저장소를 선택해요 (Hobby 무료 플랜).
2. Framework는 **Vite**로 자동 인식돼요 (`vercel.json` 포함).
3. **Environment Variables**에 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`를 넣어요. (`VITE_APP_NAME`은 선택)
4. **Deploy**를 눌러요. 받은 주소를 두 사람이 각자 휴대폰에서 열면 돼요.
5. 배포 후 확인: 첫 번째 사람이 가입 → 두 번째 사람이 가입 → 한쪽에서 체크하면 다른 쪽에 바로 반영되는지 확인해요.

> 💡 **홈 화면에 추가**를 추천해요. iPhone은 Safari 공유 버튼 → *홈 화면에 추가*, Galaxy는 Chrome 메뉴 → *홈 화면에 추가*. 앱처럼 열리고, iOS Safari가 오래 방문하지 않은 사이트의 저장 데이터를 지우는 일도 막아 줘요.

---

## 보안 설계

| 요구사항 | 구현 |
|---|---|
| 정답을 브라우저에 노출하지 않기 | 기념일은 Edge Function 비밀값 `COUPLE_ANNIVERSARY`에만 있어요. 코드·DB·번들 어디에도 없어요. |
| 서버에서 검증 | `gate` 함수가 세션 JWT를 검증한 뒤 상수 시간 비교로 정답을 확인해요. |
| 반복 입력 제한·잠금 | 같은 IP·같은 세션은 1시간에 5회 실패하면 잠기고, 전체 실패가 24시간에 20회를 넘으면 가입과 복구 모두 잠겨요. 시도를 먼저 실패로 기록해서 동시 요청으로도 우회할 수 없어요. |
| 최대 2명 | `couples`는 한 행만 가능(singleton), `profiles.slot`은 1 또는 2이고 `(couple_id, slot)`이 unique예요. 가입은 행 잠금으로 직렬화해요. |
| 자동 입장 | Supabase Anonymous Auth 세션(JWT + refresh token)을 써요. 서버는 매 요청마다 `auth.uid()` → `couple_members`로 프로필을 찾고, 저장된 user id를 그대로 믿지 않아요. |
| 세션 분실 복구 | 가입할 때 **복구 코드**(80비트 무작위)를 딱 한 번 보여 주고, DB에는 SHA-256 해시만 저장해요. 한 번 쓰면 새 코드로 바뀌어요. 기념일만으로는 이미 만들어진 프로필을 가져갈 수 없어요. |
| 데이터 분리 | 모든 테이블에 RLS가 걸려 있어요. 인증 전 세션은 아무것도 볼 수 없어요. 수정 권한은 컬럼 단위로 줬어요(별명·캐릭터·목표 제목·명언 내용·완료 여부만). |
| 하루 한 개 명언 | `unique (couple_id, date)` + `post_message` RPC. 동시에 써도 한 명만 성공하고, 다른 사람은 "상대가 먼저 남겼어요" 안내를 받아요. |
| 본인 것만 수정 | 명언은 우리 둘 다 **오늘** 것만, 체크는 자기 목표의 **오늘** 것만 수정할 수 있어요. 지난 날짜는 읽기 전용이에요. |
| 날짜 | 서버의 `kst_today()`(Asia/Seoul)가 기준이에요. 휴대폰 시계가 틀려도 다른 날짜에 기록할 수 없어요. |

**잠금을 일찍 풀고 싶을 때** (SQL Editor): `delete from private.auth_attempts;`

**기기를 잃어버렸을 때**: 새 기기에서 *원래 쓰던 사람이에요 (복구 코드)*로 들어간 뒤, 프로필 → **다른 기기 연결 끊기**를 눌러요.

**복구 코드도 잃어버렸을 때**: 아직 접속되는 기기에서 프로필 → **새 복구 코드 만들기**를 눌러요. 접속되는 기기도 없다면 SQL Editor에서 해당 프로필을 지우고 다시 가입해요 (`delete from profiles where slot = 1;`. 그 사람의 기록도 함께 지워져요).

---

## 테스트

### 빌드·타입 검사
```bash
npm run build && npm run lint
```

### DB 보안 테스트 (선택)
버려도 되는 Postgres 16에서 실행해요. 운영 DB에서는 **절대 실행하지 마세요**.
```bash
createdb suolingo_test
psql -d suolingo_test -f supabase/tests/supabase_stub.sql      # auth.uid(), 역할 등 Supabase 흉내
psql -d suolingo_test -f supabase/migrations/20261109000000_init.sql
psql -d suolingo_test -f supabase/tests/security_test.sql      # 모두 PASS → "ALL TESTS PASSED"
```
2인 제한, 외부인 차단, 명언 중복·타인 수정 차단, 지난 날짜 수정 차단, 복구 코드 교체, 기기 연결 해제, 잠금을 확인해요.

### 배포 후 수동 체크리스트
- [ ] iPhone Safari·Galaxy Chrome에서 각자 가입했는지
- [ ] 한쪽이 명언을 쓰거나 체크하면 상대 화면에 몇 초 안에 반영되는지 (Realtime)
- [ ] 상대의 명언에는 수정 버튼이 없고, 상대 목표는 누를 수 없는지
- [ ] 새로고침하거나 브라우저를 껐다 켜도 자동으로 들어오는지
- [ ] 밤 12시(한국 시간)가 지나면 체크가 미완료로 시작하고, 기록 탭에 어제 기록이 남아 있는지
- [ ] 세 번째 기기에서 가입하면 "이미 두 사람이 모두 등록했어요"가 나오는지
- [ ] 하단 메뉴가 iPhone 홈 인디케이터에 가려지지 않는지

---

## 이름 바꾸기
`.env` / Vercel에서 `VITE_APP_NAME`을 바꾸거나 `src/config.ts`의 기본값을 바꿔요. 홈 화면 아이콘 이름은 `index.html`의 `apple-mobile-web-app-title`과 `public/manifest.webmanifest`에 있어요.

## 나중에 확장하려면
- **목표 여러 개**: `goals`는 이미 사람마다 여러 개를 저장할 수 있어요(`active`, `sort_order`). UI와 insert 정책만 추가하면 돼요.
- **이모티콘**: `public/characters/expressions/manifest.json`의 감정 id를 그대로 쓰면 돼요.

## 오늘의 포춘쿠키 메시지 관리
- 메시지 목록은 Supabase **Table Editor → `fortune_messages`** 에 있어요. 지금은 **조언 32 · 명언 28 (활성 60개)** 이에요.
  - 조언: 짧고 분명한 존댓말 문장 ("~해 보세요", "~입니다")
  - 명언: 한국 속담·보편적인 격언·수오링고용 자체 문장 (출처가 불분명한 유명인 명언은 쓰지 않아요)
- 추가: 새 행을 넣고 `category`를 `advice`(조언) 또는 `quote`(명언)로 정해요. 문장은 4~80자예요.
- 빼기: 지우지 말고 `active`를 `false`로 바꿔요. 이미 뽑은 결과(`daily_fortunes`)에는 당시 문장과 분류가 그대로 남아요
  (예전 `cheer`(응원) 결과도 화면에 '응원'으로 그대로 보여요).
- 하루 최대 3번 뽑을 수 있어요(KST, 사람마다 따로). 뽑기는 서버 함수 `draw_fortune_more()`가 하고,
  `fortune_draws`에 1·2·3번째로 저장돼요(4번째는 DB가 막아요). 첫 번째는 자동 선택되고,
  `select_fortune(draw_id)`로 그날 뽑은 것 중 하나를 다시 고를 수 있어요(횟수 차감 없음).
  `daily_fortunes`에는 그날 **선택한** 문구가 들어 있어요.
- 같은 날 내가 이미 받은 문구는 다시 나오지 않고, 그날 상대가 받은 문구와 최근 30일 내가 받은 문구는 가능한 한 피해요.

## 오늘의 명언 함께 고치기
- 오늘의 명언은 하루 하나이고, 둘 중 누구든 오늘 것을 고칠 수 있어요 (지난 날짜는 둘 다 읽기만).
- 명언은 하루에 하나예요. 고치면 기존 문장을 **바꿔요**(덧붙이지 않아요). 홈과 기록 화면 모두 **마지막으로 저장한 사람**의 캐릭터·별명으로 보여 줘요(최초 작성자는 DB `author_id`에만 남아요).
- 최초 작성자와 마지막 수정자를 따로 기록해요. 둘이 거의 동시에 고치면 나중 저장이 앞의 수정을 덮지 않고, 최신 문장을 보여 준 뒤 다시 저장할지 물어봐요.

### 명언 해석 · 한줄평 반응
- 명언 카드 아래 **명언 해석 보기 ▾**를 누르면 해석이 펼쳐져요. 해석은 명언과 따로 저장돼요(`save_interpretation`, 자체 수정자·시간·버전). 명언만 고쳐도 해석은 그대로예요. 오늘 것만 고칠 수 있어요.
- 상대가 **완료한 루틴에 한줄평**을 남기면 ❤️ 👏 🔥 🥹 💚 중 하나로 반응할 수 있어요(`set_reaction`). 다시 누르면 취소, 다른 걸 누르면 바뀌어요. 오늘 것만 바꿀 수 있고, 지난 반응은 기록 화면에서 볼 수 있어요.
- 한줄평을 지우거나 체크를 풀면 반응은 숨겨질 뿐 지워지지 않아요(`routine_reactions`).
