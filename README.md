<div align="center">

<img src="public/characters/ui/mascot.png" alt="Suolingo 마스코트" width="120" />

# Suolingo

**실시간 루틴 공유 및 목표 관리 웹 서비스**

소규모 사용자 간 일상 루틴과 목표를 공유하고, 활동 기록을 실시간으로 동기화하여<br>
지속적인 목표 관리를 지원하는 웹 서비스입니다.

[Live Service](https://suolingo.vercel.app) · [GitHub](https://github.com/sbag85205-wq/Suolingo)

`React 19` `TypeScript` `Vite` `Supabase` `PostgreSQL` `Vercel`

</div>

> **이용 범위 안내** — 공개 배포 주소가 있지만, 사전에 등록된 **2명만 사용하는 개인 프로젝트**입니다.
> 가입 시 구성원끼리만 아는 확인 질문을 서버에서 검증하고, 2명이 모두 등록된 뒤에는 새 가입이 막혀 있어
> 외부 사용자는 시작 화면 이후를 이용할 수 없습니다. 아래 화면은 실제 소스코드를 데모 데이터로 실행해 캡처했습니다.

<br>

## 목차

1. [프로젝트 소개](#1-프로젝트-소개)
2. [기획 배경 및 서비스 목적](#2-기획-배경-및-서비스-목적)
3. [실제 서비스 화면](#3-실제-서비스-화면)
4. [핵심 기능](#4-핵심-기능)
5. [기술 스택](#5-기술-스택)
6. [시스템 아키텍처](#6-시스템-아키텍처)
7. [데이터베이스 구조 및 실시간 동기화](#7-데이터베이스-구조-및-실시간-동기화)
8. [사용자 인증 및 계정 복구](#8-사용자-인증-및-계정-복구)
9. [AI 협업 및 구현 과정](#9-ai-협업-및-구현-과정)
10. [서비스 배포 및 운영](#10-서비스-배포-및-운영)
11. [보안 및 데이터 관리](#11-보안-및-데이터-관리)
12. [로컬 실행 방법](#12-로컬-실행-방법)
13. [프로젝트를 통해 배운 점](#13-프로젝트를-통해-배운-점)
14. [향후 개선 방향](#14-향후-개선-방향)

<br>

## 1. 프로젝트 소개

| 항목 | 내용 |
|---|---|
| 프로젝트 유형 | 개인 프로젝트 (AX 교육 과정 외 자발적 진행) |
| 사용 대상 | 사전에 등록된 사용자 2명 (제한된 사용자) |
| 형태 | 모바일 우선 반응형 웹 (PC 브라우저 지원, 홈 화면 추가 가능) |
| 구성 | React SPA + Supabase(PostgreSQL · Auth · Realtime · Edge Functions) + Vercel |
| 개발 방식 | 직접 기획·요구사항 정의 → AI 코딩 도구와 협업 구현 → 실제 사용하며 반복 개선 |
| 배포 | [https://suolingo.vercel.app](https://suolingo.vercel.app) |

Suolingo는 두 사람이 각자의 루틴을 등록하고, 매일 완료 여부와 짧은 기록을 남기며, 서로의 진행 상황을
실시간으로 확인하는 웹 서비스입니다. 별도의 백엔드 서버를 두지 않고 **Supabase를 백엔드로 사용**하여,
데이터 접근 권한은 PostgreSQL의 **Row Level Security(RLS)** 로, 사용자 간 동기화는 **Supabase Realtime** 으로 구현했습니다.

<br>

## 2. 기획 배경 및 서비스 목적

**배경** — 운동, 독서 같은 개인 루틴은 혼자 기록하면 쉽게 흐지부지됩니다. 가까운 사람과 서로의 진행 상황을
볼 수 있으면 꾸준함을 유지하는 데 도움이 된다는 일상 속 필요에서 출발했습니다. 기존 습관 관리 앱은 개인 기록
중심이거나 기능이 많아, 소수의 사람이 가볍게 함께 쓰는 용도에 맞는 도구를 직접 만들기로 했습니다.

**목적**

- 각자의 루틴을 등록하고 하루 단위로 완료 여부를 기록한다.
- 상대방의 체크와 기록이 **새로고침 없이 바로** 보이도록 해 서로 동기를 부여한다.
- 지난 기록을 **캘린더**로 돌아볼 수 있게 한다.
- 소수의 사용자만 쓰더라도 **실제 서비스 수준의 인증·권한·데이터 보호**를 적용한다.

<br>

## 3. 실제 서비스 화면

> 개인 기록 노출을 막기 위해 운영 데이터는 사용하지 않았습니다. 시작 화면은 배포 사이트를 그대로 캡처했고,
> 나머지 화면은 **동일한 소스코드를 로컬에서 실행하고 데모 데이터(`데모 A`, `데모 B`)를 연결해** 캡처했습니다.

### 모바일

<table>
  <tr>
    <td align="center" width="33%"><b>시작 화면 (배포 사이트)</b></td>
    <td align="center" width="33%"><b>오늘의 명언 · 해석</b></td>
    <td align="center" width="33%"><b>오늘의 포춘쿠키</b></td>
  </tr>
  <tr>
    <td><img src="docs/images/mobile-welcome.png" alt="시작 화면" /></td>
    <td><img src="docs/images/mobile-home-quote.png" alt="오늘의 명언과 해석" /></td>
    <td><img src="docs/images/mobile-home-fortune.png" alt="오늘의 포춘쿠키" /></td>
  </tr>
  <tr>
    <td align="center"><b>주간 목표 · 루틴 체크 · 한줄평</b></td>
    <td align="center"><b>캘린더 기록</b></td>
    <td align="center"><b>날짜별 기록 · 반응</b></td>
  </tr>
  <tr>
    <td><img src="docs/images/mobile-home-routines.png" alt="주간 목표와 루틴 체크" /></td>
    <td><img src="docs/images/mobile-records-calendar.png" alt="캘린더 기록" /></td>
    <td><img src="docs/images/mobile-records-day.png" alt="날짜별 기록" /></td>
  </tr>
</table>

### PC

모바일 사용을 우선으로 설계해, PC 브라우저에서는 최대 480px 폭의 중앙 컬럼으로 표시됩니다.

<p align="center"><img src="docs/images/desktop-records.png" alt="PC 화면 - 기록 탭" width="820" /></p>

<br>

## 4. 핵심 기능

| 기능 | 사용자 관점 | 구현 방식 |
|---|---|---|
| **루틴 등록 · 관리** | 루틴 추가, 이름 수정, 보관/복원 (1인 최대 20개) | `goals` 테이블. 추가는 `add_goal` RPC, 개수 제한·정렬 순서는 `BEFORE INSERT` 트리거에서 처리. 보관 시 `archived_at`이 자동 기록되어 보관 이후 날짜는 통계에서 제외 |
| **일일 완료 체크** | 오늘 루틴을 눌러 완료/취소 | `set_check` RPC가 `daily_checks`에 upsert. `unique (goal_id, date)`로 하루 한 행만 존재, 날짜는 서버의 `kst_today()`로 결정 |
| **루틴 한줄평** | 루틴별로 하루 한 줄(300자) 기록 | `daily_notes` + `save_goal_note` RPC. 빈 문자열을 저장하면 삭제 처리 |
| **사용자 간 루틴 공유** | 상대방의 루틴·체크·한줄평을 함께 확인 | RLS의 SELECT 정책이 같은 그룹 구성원의 데이터만 허용. 수정 정책은 본인 데이터만 허용 |
| **실시간 동기화** | 상대가 체크하면 내 화면에 즉시 반영 | Supabase Realtime `postgres_changes` 구독 → 변경 감지 시 화면 데이터 재조회 ([7장](#7-데이터베이스-구조-및-실시간-동기화)) |
| **사용자별 진행 상황** | 이번 주(월~일) 완료 횟수, 오늘 완료 개수, 두 사람 모두 완료 시 안내 | `lib/routines.ts`에서 루틴의 시작일·보관일을 고려해 날짜별로 집계 (존재하지 않던 날은 미완료로 세지 않음) |
| **캘린더 기반 기록** | 월별 캘린더에서 날짜별 완료 상태·명언·한줄평·반응 조회, 루틴별 필터 | 월 범위(`gte`/`lte`)로 6개 테이블을 병렬 조회. 기록 당시 루틴 이름을 `goal_title`로 스냅숏해 이름이 바뀌어도 과거 기록 유지 |
| **오늘의 명언 · 해석** | 하루 하나의 명언을 두 사람이 함께 작성·수정, 해석은 접기/펼치기 | `daily_messages`의 `unique (couple_id, date)`. `post_message` / `save_interpretation` RPC가 `version`을 비교해 **동시 수정 충돌을 감지**하고 덮어쓰지 않음 |
| **포춘쿠키 (동기부여)** | 하루 최대 3번 뽑고 그중 하나 선택 | `draw_fortune_more` RPC가 서버에서 문구 선택. `draw_number between 1 and 3` 제약으로 4번째 뽑기는 DB가 거부 |
| **한줄평 반응** | 상대가 완료한 루틴의 한줄평에 이모티콘 반응 | `routine_reactions` + `set_reaction` RPC. `unique (goal_id, date, reactor_id)`로 1인 1반응 |
| **인증 · 계정 복구** | 로그인 없이 자동 입장, 기기 분실 시 복구 코드로 복구 | Supabase Anonymous Auth + Edge Function `gate` + 해시 저장 복구 코드 ([8장](#8-사용자-인증-및-계정-복구)) |
| **반응형 웹** | 모바일·PC 브라우저, 홈 화면 추가 | 모바일 우선 단일 컬럼 CSS, `safe-area` 대응, Web App Manifest |

<br>

## 5. 기술 스택

| 구분 | 기술 | 사용 내용 |
|---|---|---|
| Frontend | **React 19**, **TypeScript**, **Vite** | SPA, 화면 상태 관리(별도 상태 라이브러리 없음), 정적 빌드 |
| Backend (BaaS) | **Supabase** | 별도 서버 없이 Auth · PostgREST API · Realtime · Edge Functions 사용 |
| Database | **PostgreSQL** (Supabase) | 테이블, RLS 정책, SQL 함수(RPC), 트리거, 마이그레이션 |
| 인증 | Supabase **Anonymous Auth** | 브라우저별 익명 사용자 + JWT 세션 |
| 서버 로직 | Supabase **Edge Functions** (Deno) | 가입 검증, 복구 코드 발급·검증 (`gate`) |
| 실시간 | Supabase **Realtime** | `postgres_changes` 구독 |
| 클라이언트 SDK | `@supabase/supabase-js` | 조회, RPC, Edge Function 호출, Realtime 구독 |
| 배포 | **Vercel** | 정적 호스팅, SPA rewrite, 보안 헤더 |
| 도구 | Supabase CLI, oxlint, Python(Pillow) | DB 마이그레이션·함수 배포, 린트, 캐릭터 이미지 가공 스크립트 |

<br>

## 6. 시스템 아키텍처

별도의 API 서버 없이, 브라우저의 React 앱이 Supabase에 직접 연결하는 구조입니다.
데이터 접근 제어는 클라이언트가 아니라 **데이터베이스(RLS)** 에서 강제하고, 비밀값이 필요한 로직(가입 검증·복구 코드)만 **Edge Function**에서 처리합니다.

<p align="center"><img src="docs/images/architecture.png" alt="Suolingo 시스템 아키텍처" width="100%" /></p>

```mermaid
flowchart LR
    subgraph Client["사용자 브라우저 (Mobile / PC)"]
        UI["React SPA<br/>screens/"]
        API["lib/api.ts<br/>supabase-js"]
        LIVE["lib/live.ts<br/>Realtime 구독"]
        UI --> API
        LIVE -- "변경 시 재조회" --> UI
    end

    subgraph Supabase["Supabase"]
        AUTH["Auth<br/>Anonymous Sign-in · JWT"]
        GATE["Edge Function gate<br/>가입 검증 · 복구 코드"]
        REST["PostgREST<br/>조회 · RPC"]
        RT["Realtime<br/>postgres_changes"]
        subgraph DB["PostgreSQL"]
            PUB["public schema<br/>RLS 적용 테이블 · RPC"]
            PRIV["private schema<br/>recovery_codes · auth_attempts"]
        end
    end

    VERCEL["Vercel<br/>정적 호스팅"] -- "HTTPS" --> UI
    API -- "익명 세션" --> AUTH
    API -- "join / recover / rotate" --> GATE
    API -- "SELECT · RPC (JWT)" --> REST
    GATE -- "service_role" --> PRIV
    GATE -- "service_role" --> PUB
    REST -- "auth.uid() 기준 RLS" --> PUB
    PUB -. "publication" .-> RT
    RT -. "WebSocket" .-> LIVE
```

**요청 흐름 요약**

1. Vercel이 Vite로 빌드된 정적 파일을 HTTPS로 제공합니다.
2. 브라우저는 Supabase Auth의 익명 세션(JWT)을 발급받아 `localStorage`에 보관합니다.
3. 가입·복구처럼 비밀값이 필요한 요청은 Edge Function `gate`가 처리하고, 결과만 DB에 기록합니다.
4. 일반 조회와 쓰기는 PostgREST를 통해 이루어지며, 모든 요청에 RLS가 적용됩니다.
5. 테이블 변경은 Realtime을 통해 구독 중인 다른 사용자의 브라우저에 전달됩니다.

<br>

## 7. 데이터베이스 구조 및 실시간 동기화

### ERD

<p align="center"><img src="docs/images/erd.png" alt="Suolingo ERD" width="100%" /></p>

<details>
<summary>Mermaid ERD 보기</summary>

```mermaid
erDiagram
    couples ||--o{ profiles : "최대 2명"
    profiles ||--o{ couple_members : "기기 연결"
    profiles ||--|| recovery_codes : "복구 코드 해시"
    profiles ||--o{ goals : "루틴 소유"
    goals ||--o{ daily_checks : "날짜별 완료"
    goals ||--o{ daily_notes : "날짜별 한줄평"
    goals ||--o{ routine_reactions : "한줄평 반응"
    couples ||--o{ daily_messages : "하루 1개 명언"
    profiles ||--o{ daily_fortunes : "하루 1개 선택"
    daily_fortunes ||--|{ fortune_draws : "최대 3회"
    fortune_messages ||--o{ fortune_draws : "문구 풀"

    profiles {
        uuid id PK
        uuid couple_id FK
        smallint slot
        text nickname
        text avatar_id
    }
    couple_members {
        uuid user_id PK
        uuid profile_id FK
    }
    goals {
        uuid id PK
        uuid owner_id FK
        text title
        boolean active
        date start_date
        timestamptz archived_at
    }
    daily_checks {
        uuid id PK
        uuid goal_id FK
        uuid owner_id FK
        date date
        boolean completed
        text goal_title
    }
    daily_notes {
        uuid id PK
        uuid goal_id FK
        uuid owner_id FK
        date date
        text content
    }
    daily_messages {
        uuid id PK
        uuid couple_id FK
        date date
        uuid last_editor_id FK
        int version
        text content
        text interpretation
    }
```

</details>

### 사용자 데이터 관리 구조

| 테이블 | 역할 |
|---|---|
| `couples` | 사용자 그룹. `singleton` 컬럼의 unique 제약으로 **그룹은 1개만** 존재 |
| `profiles` | 사용자 프로필. `slot in (1, 2)` + `unique (couple_id, slot)`로 **최대 2명** 제한 |
| `couple_members` | Supabase Auth 사용자(브라우저 세션) ↔ 프로필 연결. 한 프로필에 여러 기기 연결 가능 |
| `private.recovery_codes` | 프로필별 복구 코드의 **SHA-256 해시**만 저장 (원문 미저장) |
| `private.auth_attempts` | 가입·복구 시도 기록 (IP는 해시로 저장). 실패 횟수 잠금에 사용 |

`private` 스키마는 클라이언트 역할(`anon`, `authenticated`)의 권한을 모두 회수해 Edge Function(service_role)만 접근합니다.

### 루틴 및 활동 기록 저장 구조

- **날짜 단위 기록**: 모든 일일 데이터는 `date` 컬럼(한국 시간 기준)을 가지며, 기본값과 쓰기 검증 모두 서버의 `kst_today()` 함수를 사용합니다. 휴대폰 시계가 틀려도 다른 날짜에 기록할 수 없습니다.
- **중복 방지**: `daily_checks (goal_id, date)`, `daily_notes (goal_id, date)`, `daily_messages (couple_id, date)`, `daily_fortunes (profile_id, fortune_date)`의 unique 제약과 `INSERT ... ON CONFLICT` upsert로 동시 요청에도 하루 한 행만 유지합니다.
- **과거 기록 보존**: 루틴 이름은 기록 시점의 값을 `goal_title`로 함께 저장하고, 루틴은 삭제 대신 `active = false`(보관)로 처리합니다. 스키마 변경 마이그레이션도 기존 행을 지우거나 컬럼을 삭제하지 않는 방식으로 작성했습니다.

### 사용자별 데이터 접근 권한 (RLS)

모든 public 테이블에 RLS를 켜고, 테이블·컬럼 단위로 필요한 권한만 부여했습니다.

| 동작 | 정책 |
|---|---|
| 조회 | `my_couple_id()`가 같은 그룹 구성원의 데이터만 조회 가능 |
| 체크 · 한줄평 | 본인 소유 루틴, **오늘 날짜**만 작성·수정 가능 |
| 명언 · 해석 | 같은 그룹 구성원 누구나 **오늘 것만** 수정 가능, 지난 날짜는 읽기 전용 |
| 프로필 · 루틴 | 본인 것만 수정. `UPDATE` 권한 자체를 `nickname`, `avatar_id`, `title`, `active` 등 일부 컬럼에만 부여 |
| 가입 전 세션 | `couple_members` 행이 없어 `my_profile_id()`가 `null` → 모든 정책이 거짓 → 어떤 데이터도 조회 불가 |

`my_profile_id()`, `my_couple_id()`는 `SECURITY DEFINER` 함수로 만들어 정책 내부에서 재귀 없이 호출하고, 모든 함수에 `search_path = ''`를 지정했습니다.

### 실시간 동기화 방식

```mermaid
sequenceDiagram
    participant A as 사용자 A 브라우저
    participant DB as PostgreSQL (RLS)
    participant RT as Supabase Realtime
    participant B as 사용자 B 브라우저

    B->>RT: 채널 구독 (8개 테이블 postgres_changes)
    A->>DB: set_check RPC (오늘 · 본인 루틴만 허용)
    DB->>DB: daily_checks upsert
    DB-->>RT: publication supabase_realtime 변경 전달
    RT-->>B: 변경 이벤트 (B의 SELECT 정책을 통과한 경우만)
    B->>DB: 화면 데이터 재조회 (120ms 디바운스)
    DB-->>B: 최신 상태 반영
```

`src/lib/live.ts`의 구현 방식은 다음과 같습니다.

- 하나의 채널에서 `profiles`, `goals`, `daily_messages`, `daily_checks`, `daily_notes`, `daily_fortunes`, `fortune_draws`, `routine_reactions` 8개 테이블의 `postgres_changes`(INSERT/UPDATE/DELETE)를 구독합니다.
- 이벤트의 payload를 직접 화면에 합치지 않고, **"변경이 있었다"는 신호로만 사용해 각 화면의 조회 함수를 다시 실행**합니다. 연속 이벤트는 120ms 디바운스로 묶습니다. 상태 병합 로직이 필요 없고, 화면은 항상 DB의 실제 상태를 보여 줍니다.
- 채널 재연결(`SUBSCRIBED`), 탭 복귀(`visibilitychange`), 네트워크 복구(`online`) 시에도 재조회해, 모바일 브라우저가 백그라운드에서 소켓을 끊은 뒤에도 최신 상태로 돌아옵니다.
- Realtime은 SELECT RLS 정책을 그대로 적용하므로, 그룹 외부 세션에는 변경 이벤트가 전달되지 않습니다.

<br>

## 8. 사용자 인증 및 계정 복구

두 명만 쓰는 서비스에 이메일·비밀번호 가입은 부담이 크다고 판단해, **익명 세션 + 서버 검증 + 복구 코드** 방식으로 설계했습니다.

```mermaid
sequenceDiagram
    participant U as 브라우저
    participant AUTH as Supabase Auth
    participant G as Edge Function gate
    participant DB as PostgreSQL

    U->>AUTH: signInAnonymously()
    AUTH-->>U: JWT 세션 (localStorage 저장)
    U->>G: join { 별명, 캐릭터, 확인 질문 답 } + JWT
    G->>AUTH: getUser(JWT) 세션 검증
    G->>DB: gate_begin_attempt (시도 횟수 제한 확인)
    G->>G: 정답 비교 (Secret, 상수 시간 비교)
    G->>DB: gate_join → 프로필 생성 · 세션 연결 · 복구 코드 해시 저장
    G-->>U: 복구 코드 (한 번만 표시)
```

| 단계 | 구현 |
|---|---|
| 자동 입장 | 저장된 세션으로 `my_profile_id()`를 호출해 연결된 프로필이 있으면 바로 입장. 서버가 매 요청 `auth.uid()`로 프로필을 찾으며 클라이언트가 보낸 사용자 id는 신뢰하지 않음 |
| 가입 제한 | 확인 질문의 정답은 코드·DB·번들에 없고 **Edge Function Secret**에만 존재. 2명이 등록되면 `couple_full`로 추가 가입 차단 |
| 무차별 대입 방지 | 실패를 먼저 기록한 뒤 성공 시 갱신하는 방식으로 동시 요청 우회를 막음. IP·세션별 1시간 5회, 전체 24시간 20회 실패 시 잠금 |
| 복구 코드 발급 | 80비트 무작위 코드(`XXXX-XXXX-XXXX-XXXX`)를 가입 시 **한 번만** 보여 주고, DB에는 SHA-256 해시만 저장 |
| 계정 복구 | 새 기기에서 복구 코드 입력 → 해시 일치 시 새 세션을 기존 프로필에 연결하고 **코드를 즉시 교체**(일회용) |
| 기기 관리 | 프로필 화면에서 새 복구 코드 발급(`rotate`), 다른 기기 연결 해제(`forget_other_devices`) |

<br>

## 9. AI 협업 및 구현 과정

이 프로젝트는 AX 교육에서 배운 AI 활용 개발 방식을 교육 과제 밖의 실제 문제에 적용해 본 개인 프로젝트입니다.
코드는 AI 코딩 도구와 협업하여 작성했으며, 저는 서비스의 방향을 정하고 요구사항을 구체화하고 결과를 검증·개선하는 역할을 맡았습니다.

```
일상 속 필요 발견 → 서비스 기획 → 기능 요구사항 정의 → AI 협업 구현 → 실제 테스트 → 반복 개선 → 배포 및 사용
```

| 역할 | 내용 |
|---|---|
| 주제 · 목적 설정 | 소수의 사용자가 루틴을 공유하며 꾸준함을 유지한다는 목적과 사용 대상(2명)을 정의 |
| 기능 · UX 설계 | 홈 화면 구성을 손그림 와이어프레임으로 직접 그려 전달하고, 캐릭터 원본 그림을 직접 그려 서비스에 사용 |
| 요구사항 전달 | "로그인 없이 자동 입장", "본인 것만, 오늘 것만 수정", "지난 기록은 읽기 전용", "기존 기록은 절대 삭제하지 않기" 등 규칙을 구체적으로 정의해 전달 |
| 결과 확인 · 테스트 | 구현 결과를 배포된 서비스에서 직접 사용하며 실시간 반영, 자동 입장, 날짜 전환 등 동작을 확인 |
| 데이터 관리 검토 | 마이그레이션마다 기존 데이터를 보존하는지, 권한이 의도대로 제한되는지 검토 |
| 사용 중 개선 | 사용하면서 필요해진 기능을 단계적으로 추가 (아래 이력) |
| 배포 · 관리 | GitHub 저장소, Vercel 배포, Supabase 프로젝트 설정과 마이그레이션 적용 관리 |

**개선 이력** (커밋 및 마이그레이션 기준)

| 단계 | 변경 내용 |
|---|---|
| MVP | 2인 루틴 공유, 오늘의 한마디, 목표 체크, 익명 인증 + 복구 코드, RLS 보안 테스트 |
| 화면 개편 | 손그림 와이어프레임 기준 홈 화면 재구성, 디자인 톤 정리(Pretendard), 캐릭터 세트 정돈 |
| 기록 강화 | 루틴 한줄평 추가, 캘린더에서 날짜별 명언 다시 보기 |
| 루틴 관리 | 루틴 추가·이름 수정·보관, 루틴별 체크와 한줄평 (기존 기록을 유지하는 마이그레이션) |
| 공동 작성 | 오늘의 명언을 두 사람이 함께 수정, 버전 비교로 동시 수정 충돌 감지 |
| 동기부여 | 포춘쿠키 추가 → 문구 정리 → 하루 3번 뽑기와 선택 기능 |
| 상호작용 | 명언 해석 분리(접기/펼치기), 상대 한줄평에 이모티콘 반응 |

<br>

## 10. 서비스 배포 및 운영

| 구분 | 내용 |
|---|---|
| Frontend 배포 | Vercel(Hobby) — GitHub 저장소 연동, `npm run build` → `dist/` 정적 호스팅 |
| 라우팅 · 헤더 | `vercel.json`: SPA rewrite, `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options: DENY` |
| 환경변수 | Vercel에는 공개 가능한 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`만 등록 |
| DB 변경 | `supabase/migrations/`의 SQL을 Supabase CLI(`db push`)로 적용. 2026-11-09 초기 스키마 이후 6개의 추가 마이그레이션 |
| 서버 함수 | `supabase functions deploy gate`, 비밀값은 `supabase secrets set`으로만 설정 |
| 검증 스크립트 | `supabase/tests/` — 로컬 Postgres용 보안 테스트, 운영 DB에서 읽기 전용/롤백으로 실행하는 구조·RLS 점검, 마이그레이션 전후 데이터 보존 점검 |
| 검색 노출 | `robots: noindex, nofollow`로 검색 엔진 색인 제외 |

<br>

## 11. 보안 및 데이터 관리

| 항목 | 처리 방식 |
|---|---|
| API Key | 프론트엔드에는 공개용 anon(publishable) 키만 사용. 데이터 보호는 RLS가 담당. `service_role` 키는 Edge Function 내부에서만 사용 |
| 비밀값 | 가입 확인 질문의 정답은 Edge Function Secret에만 저장 (저장소·DB·번들에 없음) |
| 환경변수 파일 | `.env`, `.env.*`, `supabase/.temp`, `.vercel`을 `.gitignore`로 제외. 저장소에는 예시 파일 `.env.example`만 포함 |
| 복구 코드 | 원문 미저장, SHA-256 해시만 저장. 사용 즉시 교체 |
| 권한 | 기본 권한을 모두 회수한 뒤 필요한 테이블·컬럼·함수만 부여. 가입 관련 함수는 service_role만 실행 가능 |
| 데이터 보존 | 루틴은 삭제 대신 보관, 마이그레이션은 기존 행·컬럼을 삭제하지 않음 |
| README 이미지 | 운영 데이터 대신 데모 데이터로 캡처 (실제 사용자 이름·기록·복구 코드 미포함) |

<br>

## 12. 로컬 실행 방법

**요구 사항**: Node.js 20.19+ 또는 22.12+, Supabase 프로젝트

```bash
git clone https://github.com/sbag85205-wq/Suolingo.git
cd Suolingo
npm install
cp .env.example .env.local     # VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY 입력
npm run dev                    # http://localhost:5173
```

<details>
<summary>Supabase 설정</summary>

1. Supabase 프로젝트를 만들고 **Authentication → Anonymous sign-ins**를 켭니다.
2. 마이그레이션을 적용합니다.
   ```bash
   npx supabase login
   npx supabase link --project-ref <project-ref>
   npx supabase db push --dry-run   # 미리보기
   npx supabase db push
   ```
3. Edge Function을 배포하고 가입 확인 질문의 정답을 Secret으로 설정합니다. (코드상 변수명은 `COUPLE_ANNIVERSARY`, `YYYY-MM-DD` 형식)
   ```bash
   npx supabase secrets set COUPLE_ANNIVERSARY=<YYYY-MM-DD>
   npx supabase functions deploy gate --no-verify-jwt   # 함수 내부에서 auth.getUser()로 JWT를 직접 검증
   ```
4. **Project Settings → API**의 Project URL과 anon 키를 `.env.local`에 입력합니다. `service_role` 키는 프론트엔드에 넣지 않습니다.

</details>

<details>
<summary>빌드 · 검증</summary>

```bash
npm run build && npm run lint

# DB 보안 테스트 — 버려도 되는 로컬 Postgres에서만 실행
createdb suolingo_test
psql -d suolingo_test -f supabase/tests/supabase_stub.sql
psql -d suolingo_test -f supabase/migrations/20261109000000_init.sql
psql -d suolingo_test -f supabase/tests/security_test.sql

# 운영 DB 구조·RLS 점검 — 읽기 전용 / 전체 롤백
npx supabase db query --remote --read-only -f supabase/tests/remote_structure_check.sql
npx supabase db query --remote -f supabase/tests/remote_rls_check.sql
```

</details>

<details>
<summary>프로젝트 구조</summary>

```
Suolingo/
├─ src/
│  ├─ screens/        Welcome · Setup · Recover · CodeNotice · Home · Records · Profile
│  ├─ components/     RoutineCard · Fortune · Interpretation · Reactions · BottomNav …
│  ├─ lib/            supabase 클라이언트 · api(조회/RPC) · live(Realtime) · date(KST) · routines(집계)
│  └─ config.ts       서비스 이름 · 문구 · 캐릭터 설정
├─ supabase/
│  ├─ migrations/     스키마 · RLS · RPC · 트리거 (7개)
│  ├─ functions/gate/ 가입 검증 · 복구 코드 Edge Function
│  └─ tests/          보안 테스트 · 운영 DB 점검 스크립트
├─ public/characters/ 직접 그린 캐릭터 이미지 (원본: image/)
├─ scripts/           캐릭터 이미지 가공 스크립트 (Python · Pillow)
├─ docs/images/       README 이미지
└─ vercel.json
```

</details>

<br>

## 13. 프로젝트를 통해 배운 점

- **권한은 데이터베이스에서 강제해야 한다** — 클라이언트에서 버튼을 숨기는 것만으로는 권한 제어가 되지 않습니다. RLS 정책과 컬럼 단위 권한으로 "본인 것만, 오늘 것만" 같은 규칙을 DB 수준에서 보장하는 구조를 경험했습니다.
- **실시간 동기화는 단순한 구조가 안정적이다** — 이벤트 내용을 화면 상태에 직접 합치는 대신 "변경 신호 → 재조회" 방식을 사용해, 모바일 환경의 연결 끊김에도 항상 DB와 같은 상태를 보여 줄 수 있었습니다.
- **동시성은 제약 조건으로 해결할 수 있다** — unique 제약, upsert, 버전 비교를 활용하면 두 사람이 동시에 같은 데이터를 수정해도 중복이나 덮어쓰기 없이 처리할 수 있었습니다.
- **운영 중인 서비스의 스키마 변경은 신중해야 한다** — 실제 기록이 쌓인 뒤에는 마이그레이션마다 기존 데이터를 보존하는 방식으로 변경하고, 적용 전후를 점검하는 과정이 필요했습니다.
- **AI 협업에서는 요구사항의 구체성이 결과를 좌우한다** — 기능 이름만 전달하기보다 권한·날짜·예외 상황 규칙을 명확히 정의할수록 의도에 맞는 구현을 얻을 수 있었고, 결과를 직접 사용하며 검증하는 과정이 중요했습니다.

<br>

## 14. 향후 개선 방향

- **자동화된 테스트 · CI** — 현재 수동으로 실행하는 DB 보안 테스트와 빌드 검사를 GitHub Actions로 자동화
- **사용자 확장 구조** — 현재 1개 그룹 · 최대 2명 구조(`singleton`, `slot`)를 여러 그룹과 초대 방식으로 일반화
- **알림 기능** — 상대가 루틴을 완료했거나 하루가 끝나기 전 미완료 루틴이 있을 때 알림 (현재 미구현)
- **통계 시각화** — 루틴별 월간 달성률, 연속 달성 일수 등 장기 추세 확인
- **타입 안정성** — Supabase 스키마에서 TypeScript 타입을 자동 생성해 프론트엔드 타입과 DB 구조를 일치

<br>

---

<sub>캐릭터 이미지는 직접 그린 손그림을 바탕으로 제작했습니다. 이 저장소에는 실제 사용자 데이터가 포함되어 있지 않습니다.</sub>
