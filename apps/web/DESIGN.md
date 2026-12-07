---
name: Tripin
description: 한 가족이 함께 고치는 여행 일정표
colors:
  bg: "#ffffff"
  subtle: "#f3f5f7"
  muted: "#e9ecef"
  line: "#e5e8eb"
  line-strong: "#d1d6db"
  line-control: "#848e9b"
  ink: "#191f28"
  ink-2: "#4e5968"
  ink-3: "#636d7b"
  ink-disabled: "#b0b8c1"
  primary: "#6b4ce6"
  primary-hover: "#5d3fd8"
  primary-active: "#4f33c2"
  primary-soft: "#f1edfe"
  primary-soft-hover: "#e6dffd"
  primary-ink: "#5432c8"
  success: "#0f7a54"
  success-soft: "#e6f6ef"
  warning: "#a35200"
  warning-soft: "#fff4e0"
  danger: "#d43f17"
  danger-hover: "#ba3510"
  danger-ink: "#c23a12"
  danger-soft: "#fdede6"
  ai: "#0b7a75"
  ai-soft: "#e3f5f3"
typography:
  display:
    fontFamily: "Pretendard Variable, Pretendard, -apple-system, BlinkMacSystemFont, system-ui, Apple SD Gothic Neo, Noto Sans KR, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 700
    lineHeight: "2.25rem"
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Pretendard Variable, Pretendard, -apple-system, BlinkMacSystemFont, system-ui, Apple SD Gothic Neo, Noto Sans KR, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: "2rem"
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Pretendard Variable, Pretendard, -apple-system, BlinkMacSystemFont, system-ui, Apple SD Gothic Neo, Noto Sans KR, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: "1.75rem"
    letterSpacing: "-0.02em"
  subtitle:
    fontFamily: "Pretendard Variable, Pretendard, -apple-system, BlinkMacSystemFont, system-ui, Apple SD Gothic Neo, Noto Sans KR, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: "1.625rem"
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Pretendard Variable, Pretendard, -apple-system, BlinkMacSystemFont, system-ui, Apple SD Gothic Neo, Noto Sans KR, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: "1.5rem"
    letterSpacing: "-0.01em"
  label:
    fontFamily: "Pretendard Variable, Pretendard, -apple-system, BlinkMacSystemFont, system-ui, Apple SD Gothic Neo, Noto Sans KR, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: "1.25rem"
    letterSpacing: "-0.01em"
  caption:
    fontFamily: "Pretendard Variable, Pretendard, -apple-system, BlinkMacSystemFont, system-ui, Apple SD Gothic Neo, Noto Sans KR, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: "1.125rem"
    letterSpacing: "-0.01em"
  tabular:
    fontFamily: "Pretendard Variable, Pretendard, -apple-system, BlinkMacSystemFont, system-ui, Apple SD Gothic Neo, Noto Sans KR, sans-serif"
    fontFeature: "tnum"
    letterSpacing: "0em"
rounded:
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  full: "9999px"
spacing:
  stack-xs: "6px"
  stack-sm: "12px"
  row-y: "12px"
  row-x: "16px"
  panel: "20px"
  panel-lg: "24px"
  gutter-md: "32px"
  section: "80px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.bg}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "40px"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  button-primary-active:
    backgroundColor: "{colors.primary-active}"
  button-primary-disabled:
    backgroundColor: "{colors.muted}"
    textColor: "{colors.ink-disabled}"
  button-secondary:
    backgroundColor: "{colors.primary-soft}"
    textColor: "{colors.primary-ink}"
    rounded: "{rounded.md}"
    height: "40px"
  button-secondary-hover:
    backgroundColor: "{colors.primary-soft-hover}"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ink-2}"
    rounded: "{rounded.md}"
    height: "40px"
  button-ghost-hover:
    backgroundColor: "{colors.subtle}"
    textColor: "{colors.ink}"
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.bg}"
    rounded: "{rounded.md}"
    height: "40px"
  button-danger-hover:
    backgroundColor: "{colors.danger-hover}"
  button-sm:
    rounded: "{rounded.sm}"
    padding: "0 12px"
    height: "32px"
  button-lg:
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "0 20px"
    height: "48px"
  input:
    backgroundColor: "{colors.bg}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "0 14px"
    height: "48px"
  input-disabled:
    backgroundColor: "{colors.subtle}"
    textColor: "{colors.ink-disabled}"
  badge-neutral:
    backgroundColor: "{colors.subtle}"
    textColor: "{colors.ink-2}"
    typography: "{typography.caption}"
    rounded: "{rounded.sm}"
    padding: "0 8px"
    height: "24px"
  badge-strong:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.bg}"
  badge-primary:
    backgroundColor: "{colors.primary-soft}"
    textColor: "{colors.primary-ink}"
  badge-success:
    backgroundColor: "{colors.success-soft}"
    textColor: "{colors.success}"
  badge-warning:
    backgroundColor: "{colors.warning-soft}"
    textColor: "{colors.warning}"
  badge-danger:
    backgroundColor: "{colors.danger-soft}"
    textColor: "{colors.danger-ink}"
  badge-ai:
    backgroundColor: "{colors.ai-soft}"
    textColor: "{colors.ai}"
  notice-info:
    backgroundColor: "{colors.primary-soft}"
    textColor: "{colors.primary-ink}"
    rounded: "{rounded.md}"
    padding: "12px 16px"
  notice-ai:
    backgroundColor: "{colors.ai-soft}"
    textColor: "{colors.ai}"
    rounded: "{rounded.md}"
    padding: "12px 16px"
  day-tab:
    backgroundColor: "{colors.subtle}"
    textColor: "{colors.ink-2}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
    width: "64px"
  day-tab-hover:
    backgroundColor: "{colors.muted}"
    textColor: "{colors.ink}"
  day-tab-selected:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.bg}"
  itinerary-row:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "12px 4px"
  itinerary-row-hover:
    backgroundColor: "{colors.subtle}"
  itinerary-row-now:
    backgroundColor: "{colors.primary-soft}"
    rounded: "{rounded.lg}"
    padding: "12px 16px"
  itinerary-row-next:
    backgroundColor: "{colors.bg}"
    rounded: "{rounded.lg}"
    padding: "12px 16px"
  place-link:
    textColor: "{colors.primary-ink}"
    rounded: "{rounded.md}"
    size: "40px"
  place-link-hover:
    backgroundColor: "{colors.primary-soft}"
  nav-item:
    textColor: "{colors.ink-2}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "6px 12px"
  nav-item-active:
    backgroundColor: "{colors.primary-soft}"
    textColor: "{colors.primary-ink}"
  tab-bar-item-active:
    textColor: "{colors.primary}"
    height: "64px"
---

# Design System: Tripin

## Overview

**Creative North Star: "조용한 일정표 (The Quiet Itinerary)"**

카테고리 표준을 정공법으로 따르는 시스템이다. 흰 바탕과 차가운 회색 단계 위에 보라 한 계열이 포인트를 맡는다. 진한 보라는 주요 동작·선택·'지금'을 가리키고, 연보라는 넓은 면(진행 중 행, 보조 버튼)을 부드럽게 물들인다. 나머지는 모두 물러선다. 장식이나 말장난 대신 여백, 정밀한 글자 크기 단계, 고정폭 숫자로 줄이 맞는 순서 번호 열이 완성도를 만든다. 품질 기준은 토스, 트리플·마이리얼트립 수준이다.

정보는 카드가 아니라 목록으로 놓인다. 하루 일정은 "순서 번호 | 분류 아이콘 | 제목·장소·메모 | 지도·길찾기" 순서로 읽히는 평평한 행의 나열이다(일정에는 시각이 없고 순서만 있다). '진행 중'·'다음' 같은 상태는 홈에서 옅은 틴트와 작은 배지로만 표시된다. 깊이는 대부분 회색 면(`subtle`)과 1px 선(`line`)의 층으로 표현하며, 그림자는 화면 위에 떠 있는 요소에만 붙는다.

AI가 만든 내용(장소 설명, 하루 요약)은 청록 계열 하나로 구분한다. 포인트 보라와 색상환에서 멀리 떨어진 색이라 두 신호가 섞이지 않는다. 사람이 쓴 내용과 AI가 쓴 내용을 눈으로 바로 가를 수 있도록, 청록은 AI가 만든 내용에만 쓰인다.

**Key Characteristics:**
- 흰 바탕, 차가운 회색 중립 단계, 단일 보라 포인트(진한 보라 + 연보라)
- 카드보다 목록, 순서 번호가 앞서는 일정 행
- Pretendard 한 서체, 순서·날짜·금액은 고정폭 숫자
- 12–16px 모서리, 평평한 면, 그림자는 떠 있는 요소에만
- AI가 만든 내용은 청록 틴트로 드러난다
- Tailwind 기본 팔레트를 비워 토큰 밖의 색은 쓸 수 없다

## Colors

차가운 회색 위에 보라 하나, 상태색 셋, AI 청록 하나. 각 색은 진한 글자색과 옅은 바탕색(`-soft`)의 짝으로 쓰인다.

### Primary
- **확신의 보라 (Confident Violet)** (`primary`): 화면의 주요 동작 버튼, 선택된 날짜 탭, 모바일 하단 탭의 활성 항목, '진행 중' 배지(strong), 포커스 링과 입력 캐럿. 흰 글자 대비 5.52:1. hover는 `primary-hover`, 눌림은 `primary-active`.
- **연보라 틴트 (Soft Lilac)** (`primary-soft`): 넓은 면을 위한 색. 지금 진행 중인 일정 행의 바탕, 보조 버튼, 상단 내비 활성 항목, '다음' 배지, info 안내. hover는 `primary-soft-hover`(텍스트 선택 영역과 입력 포커스 링에도 쓰인다).
- **깊은 보라 글자 (Deep Violet Ink)** (`primary-ink`): `primary-soft` 위에 놓이는 글자(6.86:1), 좌표가 있는 일정의 순서 번호, 장소 링크 아이콘, 강수 확률 50% 이상.

### Tertiary
- **AI의 청록 (AI Teal)** (`ai`): AI가 만든 내용의 표식 글자(하루 요약 제목 등), ai 배지·안내.
- **물빛 틴트 (Sea-glass Tint)** (`ai-soft`): AI가 만든 내용 상자(하루 요약 등)와 위 요소들의 바탕. `ai` 글자 대비 4.59:1로 현재 짝 중 가장 낮다. 이보다 옅은 글자를 올리지 않는다.

### 상태
- **숲의 초록** (`success` / `success-soft`): 완료·성공 안내(success Notice). 일정 상태에는 쓰지 않는다.
- **호박색 주의** (`warning` / `warning-soft`): 예약 필요, 마감 임박 같은 주의 안내.
- **주홍 신호 (Vermilion)** (`danger` / `danger-hover` / `danger-soft`): 주황 쪽으로 기운 빨강. 삭제 버튼(흰 글자 4.64:1)과 오류 안내의 바탕. 옅은 바탕 위 글자와 오류 문구는 `danger-ink`(4.72:1).

### Neutral
- **종이 흰색** (`bg`): 기본 바탕, 입력칸, 떠 있는 카드.
- **안개 회색** (`subtle`): 보조 면, 선택되지 않은 날짜 탭, 중립 배지, 행·고스트 버튼의 hover.
- **눌림 회색** (`muted`): 눌림, 스켈레톤, 비활성 버튼 바탕.
- **머리카락 선** (`line`): 구분선, 컨테이너 테두리. **진한 선** (`line-strong`): 스크롤바, 모서리 견본 테두리. **입력 테두리** (`line-control`, #848e9b): 입력칸의 쉬는 상태 테두리. 흰 바탕 대비 3.32:1로 WCAG 1.4.11(컨트롤 경계 3:1)을 맞춘다.
- **먹색** (`ink`): 본문과 제목. **먹 2** (`ink-2`): 본문 보조, 필드 라벨, 고스트 버튼 글자. **먹 3** (`ink-3`): 장소, 날짜·개수 메타, 힌트, placeholder. **비활성 먹** (`ink-disabled`): 비활성 상태 글자에만.

### Named Rules
**The 보라 하나 Rule.** 진한 `primary`는 주요 동작, 선택, '지금'에만 쓴다. 넓은 면은 연보라 `primary-soft`가 맡는다. 장식, 제목 강조, 링크 색칠에는 어느 쪽도 쓰지 않는다.

**The 청록은 AI만 Rule.** `ai`와 `ai-soft`는 AI가 만든 내용에만 쓴다. 사람의 편집이나 일반 강조에 청록을 쓰면 이 신호가 무너진다.

**The 토큰 밖 금지 Rule.** `@theme`에서 `--color-*: initial`로 기본 팔레트를 비웠다. 새 색이 필요하면 `src/index.css`에 이름 있는 토큰으로 추가하고 이 문서에 역할을 적는다. 글자는 바탕 대비 4.5:1 이상(현재 짝들은 4.59–16.6:1).

## Typography

**Body Font:** Pretendard Variable (Apple SD Gothic Neo, Noto Sans KR, system-ui로 대체)

**Character:** 한 서체로 모든 위계를 만든다. 위계는 크기보다 굵기(Bold 700 / SemiBold 600 / Medium 500 / Regular 400)와 색 단계(`ink` → `ink-3`)로 나뉜다. 본문 자간 -0.01em, 제목(h1–h3) -0.02em, `word-break: keep-all`로 한국어 어절을 끊지 않는다.

### Hierarchy
- **Display** (700, 28/36): 화면의 단 하나의 제목(페이지 h1).
- **Headline** (700, 24/32): 큰 구획 제목.
- **Title** (700, 20/28): 여행 이름 같은 패널 제목.
- **Subtitle** (600, 18/26): 날짜 제목, 패널 헤더, 앱 이름(700), 빈 화면 제목.
- **Body** (400, 16/24): 본문, 입력값, 일정 제목(600), 경비 금액(600).
- **Label** (500–600, 14/20): 버튼, 필드 라벨, 장소·메모, 안내 문구.
- **Caption** (400–600, 13/18): 배지, 힌트·오류 문구, 날짜 탭 보조 줄, 일정 순서 번호(600).

### Named Rules
**The 고정폭 숫자 Rule.** 순서 번호, 날짜, 기간, 금액, 기온, 숫자 상세는 `tabular`(tabular-nums, 자간 0)로 쓴다. 일정 행의 순서 번호 열은 20px 폭에 오른쪽 정렬로 고정되어 세로로 줄이 맞는다.

**The 순서 먼저 Rule.** 일정에는 시각이 없고 순서만 있다. 일정 행은 순서 번호가 맨 앞에 오며, 이 번호는 지도 핀 번호와 같다. 시각 열이나 '몇 시' 표시를 새로 만들지 않는다. 번호가 없는 표시 전용 줄(숙소 앞뒤 줄)도 번호 열 폭을 비워 두어 열을 지킨다.

## Layout

- **컨테이너:** 본문 최대 폭 1152px(`max-w-6xl`), 좌우 여백 20px, md 이상 32px. 단일 목적 화면은 768px(`max-w-3xl`).
- **셸:** 상단 56px 고정 헤더(흰색 95% + 배경 흐림, 아래 `line`). md 미만에서는 상단 내비를 숨기고 64px 하단 탭 바(아이콘 22px + caption 라벨, safe-area 여백 포함)로 바꾼다.
- **리듬:** 일정 행 위아래 12px, 행 사이는 간격 없이 hairline(`line`) 하나, 패널·카드 안쪽 20px(md 24px), 필드 라벨–입력 6px, 큰 구획 사이 80px + 위 `line` 구분선.
- **일정 화면 폭:** 672px(`max-w-2xl`) 한 칼럼. 지도가 켜지면 lg 이상에서 1152px 두 칼럼(왼쪽 지도 sticky, 오른쪽 목록).
- **밀도:** 터치 대상은 32px(sm) 이상, 주요 입력과 하단 고정 버튼은 48px.

## Elevation & Depth

평평함이 기본이다. 깊이는 흰 면과 `subtle` 면의 층, 1px `line`으로 만든다. 그림자는 화면 위에 떠 있는 요소에만 붙는다.

### Shadow Vocabulary
- **raised** (`box-shadow: 0 1px 2px rgb(25 31 40 / 0.04), 0 2px 8px rgb(25 31 40 / 0.06)`): 바탕 위에 살짝 떠 있는 요소. segmented(일정 | 경비 전환, 숙소 추가 탭)의 고른 칸, 지도 핀.
- **overlay** (`box-shadow: 0 4px 12px rgb(25 31 40 / 0.08), 0 16px 40px rgb(25 31 40 / 0.12)`): 화면 위 레이어. Menu·SelectMenu 팝업, 장소 검색 결과 목록, Sheet·Dialog, 끌고 있는 일정 행.

### Named Rules
**The 떠 있는 것만 Rule.** 목록 행, 입력칸, 탭, 버튼, 안내 문구는 그림자가 없다(끌어서 들어 올린 행만 잠시 overlay). 상태는 그림자가 아니라 틴트로 표시한다.

## Shapes

부드럽지만 둥글둥글하지 않은 모서리. 작은 요소일수록 작은 반경을 쓴다.

- **sm (8px):** 배지, sm 버튼, 상단 내비 항목, 스켈레톤.
- **md (12px):** 버튼, 입력, 일정 행, 날짜 탭, 안내 문구.
- **lg (16px):** 떠 있는 카드, 빈 화면 아이콘 타일.
- **xl (20px):** 큰 조립 컨테이너, 홈 카드.
- **full:** 프로필 사진, 원형 표식.

테두리는 1px `line` 하나뿐이다. 아이콘은 lucide 선 아이콘(버튼 16/18/20px, 행 안 12–14px)을 쓴다.

## Components

### Buttons
차분하고 단단하다. 누르면 살짝(0.98) 줄어든다.
- **Shape:** md 12px(sm 크기는 8px). 높이 sm 32 / md 40 / lg 48px, 글자 label(lg는 body), SemiBold.
- **Primary:** `primary` 바탕, 흰 글자. 영역마다 하나: 일정 목록 헤더의 '일정 추가', 모바일 하단 고정 '저장'(lg, 전체 폭).
- **Secondary:** `primary-soft` 바탕 + `primary-ink` 글자. 빈 화면 안의 추가, '일정에서 보기'.
- **Ghost:** 투명 바탕 + `ink-2`, hover 시 `subtle`. 취소, 되돌리기, 다시 시도.
- **Danger:** `danger` 바탕 + 흰 글자. 삭제에만.
- **Hover / Focus:** 배경색 전환 150ms `ease-out-expo`. 포커스는 전역 2px `primary` 외곽선(2px 띄움). 비활성은 `muted` 바탕 + `ink-disabled`. 로딩은 아이콘 자리에 회전 스피너, `aria-busy`.
- **Icon Button:** 정사각(32/40/48), 기본 ghost, 라벨은 필수(`aria-label` + title).
- **Cursor:** 마우스 포인터가 있는 기기(`(hover: hover) and (pointer: fine)`)에서만 버튼·탭·select에 `cursor: pointer`. 비활성에는 주지 않는다. `index.css` base에 전역으로 있으니 컴포넌트마다 `cursor-pointer`를 붙이지 않는다.

### Badges
- **Style:** 24px 높이, sm 모서리, caption SemiBold, 옅은 바탕 + 진한 같은 계열 글자. 아이콘이 있으면 12px.
- **strong:** `primary` 바탕 + 흰 글자. 옅은 배지들 사이에서 '지금' 하나를 세운다. 지금 진행 중인 것(홈의 '진행 중' 일정, 여행 목록의 진행 중 여행 'n일차')에만 쓴다.
- **용도:** 진행 중 strong, 다가오는 여행 'D-n'·구성원 '나' primary, 모든 날 일정 있음 success, 일정 없는 날 warning, AI가 만든 내용 ai.

### Inputs / Fields
- **Style:** 흰 바탕, 1px `line-control` 테두리, md 모서리, 높이 48px, 좌우 14px, body 글자. 라벨은 항상 위(label Medium `ink-2`), 선택 항목은 "(선택)", 힌트·오류는 아래 caption.
- **Focus:** 테두리 `primary` + 3px `primary-soft-hover` 링. hover 시 테두리 `ink-3`.
- **Error / Disabled:** 오류는 테두리 `danger`, 문구 `danger-ink`(무엇이 틀렸고 어떻게 고치는지). 비활성은 `line` 테두리 + `subtle` 바탕 + `ink-disabled` (비활성 컨트롤은 대비 기준 예외).
- **Select:** 같은 모양에 오른쪽 18px 아래 화살표(`ink-3`).
- **경계 대비:** 입력을 받는 컨트롤의 테두리는 `line-control` 이상으로 둔다. `line`(1.23:1)은 구분선·카드용이며 컨트롤 경계로 쓰지 않는다.

### Navigation
- **상단(md 이상):** 앱 이름(subtitle Bold) 왼쪽, 내비 항목 오른쪽. 항목은 label SemiBold `ink-2`, hover `subtle`, 활성은 `primary-soft` + `primary-ink`.
- **항목:** 홈(House) · 여행(CalendarDays) 두 개. 상단 내비와 하단 탭 바가 같은 목록을 쓴다.
- **하단 탭 바(md 미만):** 2칸, 높이 64px, 위 `line`. 비활성 `ink-3`, 활성 `primary`(글자와 아이콘).

### Day Tabs (signature)
날짜를 고르는 가로 스크롤 탭. 각 탭은 최소 64px 폭, 두 줄(label SemiBold "1일차" + caption tabular "3.1 월"). 선택되지 않은 탭은 `subtle` 바탕 + `ink-2`(hover `muted`), **선택된 탭은 `primary` 바탕 + 흰 글자, 보조 줄은 `primary-soft`**. 좌우 화살표·Home·End 키로 이동한다.

### Itinerary Row (signature)
하루 일정의 한 줄. 일정에는 시각이 없고 순서만 있다. 순서 번호(20px 열, caption SemiBold tabular, 오른쪽 정렬, 좌표가 있으면 `primary-ink` 없으면 `ink-3`) | 분류 아이콘 타일(32px `subtle` md 모서리, 아이콘 `ink-2`: 식사·관광·이동·숙소·기타) | 제목(body SemiBold) 아래 한 줄 | 오른쪽 장소 링크. 행 사이는 hairline, 행 안쪽 위아래 12px, 행 버튼은 md 모서리 + hover `subtle`.
- **제목 아래 줄:** 장소 설명(두 줄까지) → 장소 이름(제목과 다를 때, 한 줄 말줄임) → 주소 중 앞에서부터 있는 하나만, label `ink-3`. 그 아래 메모(label `ink-2`, 두 줄), 연결된 경비 합계(caption tabular `ink-3` + WalletCards 12px).
- **장소 링크:** 장소가 있으면 '지도'(Map)와 '길찾기'(Navigation, 현위치에서 대중교통) 아이콘 링크 두 개. 각각 40px 누름 영역, 18px 아이콘, `primary-ink`, hover `primary-soft`. 모바일은 위아래로 쌓고 md 이상은 가로. 새 창으로 구글 지도를 연다.
- **진행 중 (홈):** 행이 아니라 lg 모서리 상자. `primary-soft` 바탕, 안쪽 12/16px, 위에 '진행 중' strong 배지, `aria-current="step"`. 홈의 오늘 일정 목록에서는 같은 일정 행이 `primary-soft` 바탕으로 강조된다.
- **다음 · 첫 일정 (홈):** 흰 바탕 + `line` 테두리 lg 상자, 위에 "다음 일정"/"첫 일정"(caption SemiBold `ink-3`), 아래 전체 폭 '길찾기'(primary md, Navigation).
- 방문함 체크는 목록 행에 표시하지 않는다(편집 시트 안에서만 보인다).
- 로딩은 같은 행 모양의 스켈레톤(1.4s 맥박)으로 보여 준다.

### Auth (로그인 · 초대)
- **틀:** 앱 헤더·하단 탭 없음. 최대 폭 384px 한 칼럼. 위에 심볼+글자 로고(높이 48px)와 headline 제목·body 설명, 아래에 행동. 모바일은 행동을 화면 아래(엄지 쪽)에, md 이상은 한 덩어리로 세로 가운데.
- **Google 버튼:** Google 브랜딩 가이드대로 흰 바탕 + `line-control` 테두리 + 컬러 G 로고, 높이 48px, body SemiBold `ink`. 브랜드 보라로 칠하지 않는다. 문구는 "Google 계정으로 계속하기"(초대 화면은 "참여하기", 초대 안 된 계정 오류 뒤에는 "다른 Google 계정으로 계속하기"). 누르면 스피너 + "Google로 이동 중".
- **오류:** 서버가 `/login?error=` 로 돌려보낸 사유를 버튼 위 Notice로: not_invited·invite_invalid(warning), cancelled(info), failed(danger).

### Trips (여행 목록, `/trips`, 하단 탭 '여행')
- headline "여행" + 오른쪽 '새 여행'(primary md). 묶음: 진행 중 → 다가오는 여행(가까운 순) → 지난 여행(최근 순), 진행 여부는 여행지 현지 날짜. 묶음 제목은 label SemiBold `ink-2` + tabular 개수 `ink-3`.
- **행 (카드 아님, hairline 구분, 전체가 링크, hover `subtle`):** 이름(body SemiBold, 지난 여행은 `ink-2`) + 배지(진행 중 `strong` "n일차", 예정 `primary` "D-n") → tabular 기간 · 박수 → 핀 아이콘 + 여행지 · 일정 n개 → 오른쪽 ›.
- 여행이 없으면 EmptyState + '첫 여행 만들기'(primary lg).

### Trip (일정 화면, `/trips/:tripId/day/:n`)
- **틀:** '여행 목록' 뒤로 가기 → headline 여행 이름 + tabular 기간·여행지 메타(오른쪽에 '여행 관리' ⋯ IconButton) → 날짜 탭(`n일차` / `3.2 화`, 선택은 `primary`, URL의 day와 같이 움직임) → 그날 제목(subtitle) + 개수 + '일정 추가'(primary md, 영역마다 하나).
- **일정 행:** Itinerary Row 그대로. (일정 옮기기 모드에서만) 왼쪽 손잡이(GripVertical, `ink-3`, hover `ink`, 32×48 터치 영역, `touch-action: none`). 행을 누르면 편집 시트.
- **숙소 앞뒤 줄 (표시 전용):** 그날 일정이 있으면 목록 맨 위에 "숙소에서 출발", 맨 아래에 "숙소로 돌아가기"를 보탠다(DB에 없는 줄, 어느 숙소인지는 묵는 기간과 숙소 일정으로 정한다: shared `stay-bookends.ts`). 번호 자리는 비우고 숙소 아이콘 타일 + 제목(body SemiBold `ink-2`) + 숙소 이름 또는 "숙소 미정"(label `ink-3`) + 장소 링크. 편집·끌기·지도 핀이 없고, 목록과는 hairline으로 나뉜다.
- **일정 옮기기 모드:** 그날 일정이 하나라도 있으면 날짜 제목 옆에 ghost '일정 옮기기'(ArrowUpDown). 누르면 손잡이가 나타나고, 버튼 자리는 primary '완료'(Check)만 남으며('일정 추가' 숨김), 그 아래 caption "손잡이를 끌어 순서를 바꾸고, 오른쪽 달력 버튼으로 다른 날로 옮겨요." 모드 중에는 행을 눌러도 편집 시트가 열리지 않고, 장소 링크 자리에 '다른 날로 옮기기' IconButton(CalendarSync)이 온다. 숙소 앞뒤 줄의 링크도 숨긴다. 평소에는 손잡이가 없고 끌 수 없다. 날짜를 바꾸거나 일정 | 경비를 바꾸면 모드가 꺼진다.
- **다른 날로 옮기기 (Sheet):** "{제목}을(를) 옮길 날을 골라요." → '그날의' 두 칸 라디오(맨 앞에 ArrowUpToLine / 맨 뒤에 ArrowDownToLine, 기본 맨 뒤, 고른 칸 `primary` 테두리 + `primary-soft` + `primary-ink`) → 날짜 목록(48px 이상 행, `line` 테두리 md 모서리, hover `subtle`: tabular "n일차" label SemiBold + 날짜 body + caption "일정 n개 · 첫 일정 외" 또는 "일정 없음", 지금 날은 흐리게 + "지금 날"). 날짜를 누르면 바로 옮긴다. 옮기면 방문함이 풀리고 연결된 경비의 날짜도 따라간다.
- **옮긴 뒤:** 원래 날 목록 위에 success Notice "'{제목}'을(를) n일차로 옮겼어요" + '되돌리기'(ghost sm, Undo2). 실패하면 danger Notice.
- **끌어서 놓기 (dnd-kit):** 손잡이로만 시작(4px 이동 뒤), 세로로만, 목록 밖으로 못 나감. 끄는 동안 그 행만 md 모서리 + overlay 그림자로 들린다. 키보드는 손잡이에서 Space → 위·아래 → Space, Esc 취소. 스크린리더 안내는 한국어. 순서는 화면에 먼저 반영하고 저장 실패면 되돌리며 danger Notice.
- **여행 관리 (케밥 ⋮ → Menu):** 버튼 아래에 붙어 뜨는 메뉴(Popover API, 오른쪽 끝을 버튼에 맞춤, 바깥 클릭·Esc로 닫힘): '여행 수정'(`ink`, 오른쪽 `ink-3` "이름·기간·여행지") → `/trips/:id/edit`, '여행 삭제'(`danger-ink`, hover·포커스 `danger-soft`). 삭제를 고르면 확인 Dialog: "이 여행을 삭제할까요?"(title) + 함께 지워지는 것(일정 n개, 경비·숙소)과 되돌릴 수 없음 → '여행 삭제'(danger lg 전체 폭) + 취소(ghost). 지우면 메인으로.
- **지도 (Google Maps JavaScript API):** 모바일·태블릿은 날짜 탭 아래·목록 위(높이 224/288px), lg 이상은 왼쪽 열(일정 목록은 오른쪽)에 고정(sticky, 화면 높이). xl 모서리, 불러오는 중은 `muted` 스켈레톤, 실패는 `subtle` 안내, 설정(브라우저 키·Map ID)이 없으면 숨기고 한 칼럼.
  - 핀: 좌표가 있는 일정만. 28px `primary` 원 + 흰 2px 테두리 + 흰 Bold 순서 번호(= 목록 번호), raised 그림자. 강조되면 `primary-active` + 1.25배.
  - 선: 순서대로 핀을 잇는 직선(`primary`, 3px, 불투명도 0.85). 도로 경로는 그리지 않는다.
  - 핀 2개 이상이면 모두 보이게 맞추고(여백 48px), 1개면 그 자리 확대, 없으면 여행지 중심.
  - 연동: 핀을 누르면 목록의 그 일정이 `subtle`로 강조되고 화면 안으로 스크롤, 목록에 마우스를 올리면 핀이 강조된다. 좌표 없는 일정 수는 지도 아래 caption으로 알린다.
- **순서 번호:** 일정 행의 분류 아이콘 왼쪽(일정 옮기기 모드면 손잡이 오른쪽)에 tabular caption 번호(좌표가 있으면 `primary-ink`, 없으면 `ink-3`). 지도 핀 번호와 같다.
- **빈 날:** EmptyState(행동 버튼 없이, 위의 '일정 추가'를 가리킨다).
- **일정 추가:** 그날 제목 옆 '일정 추가'(primary) 하나. 누르면 여러 개를 한 번에 넣는 '일정 추가' 시트가 열린다. 좁은 화면에서는 버튼이 제목 아래 줄로 내려가 오른쪽 정렬된다.

### Expenses (여행 경비, `/trips/:tripId/expenses/day/:n`, 설계는 `docs/expenses.md`)
- 여행 화면 헤더 아래 '일정 | 경비' 전환: segmented(`subtle` 바탕 p-1, 고른 쪽 `bg` + raised, 36px, 아이콘 CalendarDays/WalletCards), 모바일 전체 폭·sm 이상 288px. 링크(`aria-current="page"`), 날짜 탭은 같은 n일차를 유지한다. 경비 쪽에는 지도가 없고 한 칼럼.
- 그날 합계 카드: `subtle` lg 모서리, "이날 쓴 돈"(label SemiBold `ink-2`) → 원화 합계(headline Bold tabular) → 외화가 있으면 통화별 합계(label `ink-3`) → hairline 아래 "여행 전체 n원 · m건".
- 경비 행: 32px 분류 타일(식비 Utensils · 교통 TramFront · 숙박 BedDouble · 관광·입장 Ticket · 쇼핑 ShoppingBag · 기타 Receipt) + 내용(body SemiBold) + "분류 · 현금/카드 (· 청구 금액)"(caption) + 오른쪽 금액(body SemiBold tabular), 외화면 아래 "≈ n원"(caption). 행 전체가 버튼(편집 시트).
- 추가·편집 시트: 금액 줄 = 통화 SelectMenu(lg 56px) + 큰 금액 입력(56px, title Bold, 오른쪽 정렬, 앞에 통화 기호 `ink-3`, 숫자 키패드). 바로 아래 "≈ n원"(SemiBold `ink-2`) + "1엔 = 9.12원 (오늘 환율|내 환율|기록할 때 환율|직접 입력)"(caption) + '환율 바꾸기' 텍스트 버튼, 자동 환율이면 출처 링크 "Rates By Exchange Rate API". 환율을 못 받으면 환율 입력칸을 바로 보인다. 분류·결제는 일정 편집의 분류 칩과 같은 라디오 칩, 결제는 지난번 고른 것을 기억(localStorage). 편집에서 외화면 `subtle` 상자에 '청구 금액 입력'(카드 실제 청구 원화) ↔ '환율로 다시 계산하기'.
- **준비 경비:** 경비 쪽 날짜 탭은 `전체(요약) | 준비(여행 전) | 1일차 …`. 준비 화면은 제목 "여행 준비", 카드 "준비에 쓴 돈". 시트의 날짜 첫 항목 "준비 (여행 전)", 준비면 '결제일 (선택)'(날짜 입력)이 보이고 '연결할 일정'은 숨긴다. 새 준비 경비는 원화로 시작. 분류 칩에 항공(Plane)·보험(ShieldCheck)·통신(Smartphone)은 준비일 때만(이미 그 분류인 경비를 편집할 때는 유지). 준비 행 caption에 "11월 2일 결제". '전체' 카드에 준비/여행 중 2칸을 현금/카드 위에, 날짜별 목록 맨 위에 '준비' 줄.
- 일정 연결은 **선택**: 경비 시트의 '연결할 일정 (선택)'(SelectMenu block, 기본 "연결 안 함", 그날 일정만, 날짜를 바꾸면 그날 일정이 아니면 연결을 푼다) + "길거리·편의점처럼 일정에 없는 곳에서 쓴 돈은 연결하지 않아도 돼요" caption. 연결된 경비 행은 caption 앞에 Link2 + 일정 이름.
- 일정 편집 시트: 메모 아래 `subtle` 상자 "여기서 쓴 돈을 이 일정에 연결해 기록해요" + secondary sm '이 일정 경비 기록'(WalletCards) → 편집 시트를 닫고 이 일정이 연결된 경비 시트(날짜·내용·분류 미리 채움). 고친 내용은 저장되지 않는다고 caption으로 알린다. 일정 행에는 연결된 경비 합계를 통화별로 caption(WalletCards 12px)으로.
- '전체' 탭(경비 쪽 날짜 탭 맨 앞, "전체/요약", `/trips/:id/expenses/all`): 합계 카드(여행 전체 원화 headline + 건수·통화별 + hairline 아래 현금/카드 2칸) → '분류별' 막대 목록(큰 순, 아이콘·이름·원화·비율 글자 + 8px 둥근 막대 `primary`, 트랙 `subtle`, 비율은 전체 대비) → '날짜별' 막대 목록(n일차·날짜·원화, 막대는 가장 많이 쓴 날 대비, 없으면 "—", 행을 누르면 그날 경비). 단일 계열이라 한 색, 값은 모두 글자로 있어 범례·툴팁 없이 표처럼 읽힌다.
- 홈(여행 중): '전체 일정 보기' 위에 같은 모양의 링크 행 "오늘 쓴 돈 · n원 · m건"(없으면 "기록하기") → 오늘 경비.
- 여행 폼: 기간 아래 '현지 통화'(SelectMenu block, 시간대로 추정, 직접 고르면 고정) + 원화가 아니면 '내 환율 (선택)'.
- 여행 수정에서 없어지는 일차의 경비도 확인 대화상자에 "일정 n개 · 경비 m건"으로 함께 보인다.

### Packing (준비물, `/trips/:tripId/packing`, 설계는 `docs/packing.md`)
- 여행 화면 보기 전환이 `일정 | 경비 | 준비물` 세 칸(sm 이상 384px, 아이콘 Luggage). 준비물은 날짜와 무관해 날짜 탭과 지도가 없다.
- 머리: subtitle "준비물 · n개" + 오른쪽 케밥 Menu('준비물 초기화'(ListRestart, 하위 메뉴: 기본 목록에서 · 추천 목록에서 · 지난 여행에서 → 지금 목록이 있으면 확인 Dialog "준비물을 초기화할까요?" + danger lg '초기화', 지우고 다시 채움) · 기본 목록으로 저장 · 목록이 있으면 맨 끝에 위험 항목 '준비물 비우기' → 확인 Dialog("준비물을 모두 비울까요?" + 개수·체크한 개수, 기본 목록은 그대로, 되돌릴 수 없음 → danger lg + ghost 취소)).
- 단계 전환: 머리 아래 segmented `출발할 때 | 돌아올 때`(링크 `/packing/out`·`/packing/return`, sm 이상 288px) + 아래 caption 한 줄 안내. `/packing`으로 오면 여행지 오늘이 첫날 전이면 출발할 때, 아니면 돌아올 때. 돌아올 때는 '할 일' 묶음이 없고, 체크·진행 카드·묶음 개수가 모두 그 단계 체크를 쓴다. 체크한 게 있으면 메뉴에 '체크 모두 풀기'(RotateCcw, hint 단계 이름) → 확인 Dialog(primary lg).
- 진행 카드: `subtle` lg, "준비 완료"(할 일과 물건을 함께 센다) / 돌아올 때는 "다시 챙긴 짐"(label SemiBold `ink-2`) → "12 / 30"(headline tabular, 전체는 `ink-3`) → 8px 둥근 막대 `primary`(트랙 `muted`). 다 챙기면 success 글자 "다 챙겼어요".
- '내 준비물만 보기' 스위치(늘 보임, 기본 켬, 기기에 기억(localStorage), 48px 행: label SemiBold 제목 + caption 설명 / 오른쪽 48×28 트랙 켬 `primary` · 끔 `line-control`, 흰 손잡이 raised): 켜면 챙길 사람이 공용이거나 나인 준비물만, caption에 숨긴 개수. 진행 카드와 묶음 개수도 보이는 것만 센다. 빠른 추가는 늘 공용.
- 분류 묶음(할 일 ListTodo · 필수품 Star · 의류 Shirt · 위생용품 ShowerHead · 전자기기 Plug · 있으면 좋은 것 Lightbulb · 기타 Package 순): 제목 label SemiBold `ink-2` + 아이콘 + tabular "체크/전체".
- 행: 48px 체크 영역(20px 상자, 방문함과 같은 모양, 누르는 즉시 저장·실패하면 되돌림) | 제목(body SemiBold, 체크하면 `ink-3` 취소선) + **수량은 2 이상일 때만** `×n`(label SemiBold tabular `ink-2`) + 메모(label `ink-3`, 두 줄) | 오른쪽 챙길 사람 24px 아바타. 행을 누르면 '준비물 고치기' 시트(이름 → 수량 −/+ → 분류 칩 → 챙길 사람 칩(공용·가족) → 메모 → 저장 / 지우기).
- 맨 아래 빠른 추가: 분류 SelectMenu(field 48px) + 이름 입력 + '추가'(primary lg). 수량은 1.
- 빈 목록: EmptyState(Luggage) + '기본 목록으로 시작 (n개)'(secondary, 기본 목록이 있을 때, 없으면 '추천 목록으로 시작 (n개)') + '지난 여행에서 가져오기'(ghost → 여행 고르기 시트). 가져온 뒤 success/info Notice로 가져온 수·건너뛴 수.
- 가족 화면 '기본 준비물': 비었으면 `subtle` 상자에 '추천 목록으로 채우기'(secondary sm), 있으면 목록 아래 빠진 추천만 '추천 목록에서 n개 더하기'(ghost sm). 행(32px 분류 타일 + 이름 + 수량 −/+ sm + 빼기) → 더하기 줄(분류 + 이름 + secondary '더하기', 같은 이름이면 오류) → '기본 목록 저장'(primary lg, 바뀌었을 때만) + '되돌리기'.
- 홈(여행 중, 마지막 날): 카드 맨 아래 같은 모양의 링크 행 "돌아갈 짐 챙기기" → `/packing/return` (준비물이 있을 때만).
- 홈(여행 전, 언제나): '일정 채우기' 아래 링크 행 Luggage "준비물 챙기기". 오른쪽(경비 금액과 같은 자리)에 출발 전날에만 warning 배지 "n개 남음"(항목 수) / success "모두 챙김", 목록이 없으면 언제나 "목록 만들기".

### Stays (숙소 프리셋)
- 여행마다 저장하는 숙소. 일정의 장소로 바로 쓰는 프리셋이다(여행마다 최대 20곳).
- 일정 화면 헤더: 케밥(⋮) 왼쪽에 ghost 버튼 `BedDouble` + "숙소" + 개수(`ink-3`, tabular). 누르면 '숙소' 시트: 저장한 숙소 목록 아래 '숙소 추가'(secondary, Plus, 전체 폭). 이 버튼을 눌렀을 때만 그 자리에 추가 폼이 열리고, 폼의 '숙소 추가'로 저장한다.
- **묵는 기간 (선택):** 추가 폼 맨 위와 고치기에 '묵는 기간'(Date Range 칸, 체크인 날–체크아웃 날, 1박 이상, 여행 기간 안). hint "정하면 일정 화면에서 그날 묵는 숙소로 출발·돌아가기를 보여 줘요." 목록 행에는 tabular caption `ink-2` "3월 1일 (토) – 3월 3일 (월) · 2박".
- 장소를 고르는 방법은 두 탭(segmented: `subtle` 바탕, 고른 탭은 `bg` + raised 그림자): **검색**(구글 장소 검색) / **구글 지도 링크**(붙여 넣고 '가져오기' → 서버가 짧은 링크를 풀어 좌표를 꺼냄 → '위치를 찾았어요' 카드에서 이름 확인 후 추가). 실패는 caption `danger-ink`로 이유를 말하고 검색을 권한다.
- **별칭(선택, 50자):** 가족이 부르는 이름(예: "오사카 숙소"). 있으면 목록·칩·새 일정 제목에 숙소 이름 대신 쓰고, 일정의 장소 이름은 구글 이름 그대로 둔다. 링크로 추가할 때 '위치를 찾았어요' 카드에서 정하거나, 목록의 연필 버튼으로 정하고 바꾼다(빈칸으로 저장하면 지움).
- 목록 행: 36px `subtle` 상자에 `BedDouble` + 별칭 또는 이름(body SemiBold) + 별칭이 있으면 원래 이름, 없으면 주소(caption) + '지도' 링크 + 별칭(연필) IconButton + 지우기 IconButton. 고칠 때는 행이 숙소 이름 + '별칭 (선택)' 입력칸 + (여행 화면에서) 묵는 기간 칸 + 오른쪽 정렬 '취소'(ghost sm) · '저장'(primary sm)으로 바뀐다(별칭 칸에서 Enter 저장, Esc 취소).
- 프리셋 칩: 36px 알약(`line-control` 테두리, label SemiBold `ink`, 이름 말줄임 + 끝 아이콘 `ink-3`), hover면 `primary-soft`/`primary`. 위에 `BedDouble` + 제목(label SemiBold `ink-2`)과 caption 설명.
  - '일정 추가' 시트: 검색창 아래 "또는" 구분선(hairline + caption) → "저장한 숙소에서 불러오기"(끝 아이콘 `+`, 누르면 숙소 분류 일정으로 쌓임). 저장한 숙소가 없으면 점선 상자로 일정 화면의 '숙소'에서 저장하라고 알린다. 숙소를 불러오기 전에는 이 부분을 그리지 않는다.
  - '일정 편집' 시트: 장소 아래 "저장한 숙소로 설정"(끝 아이콘 `→`, 장소를 채우고 분류를 숙소로). 숙소가 없으면 숨긴다.
- 새 여행 폼: 기간 아래 '숙소 (선택)' — 같은 추가 탭과 목록, 여행을 만들 때 함께 저장. 여행 수정 폼에는 없다(여행 화면에서 관리).

### Menu (버튼 아래 팝업 메뉴)
- **하위 메뉴:** 항목 끝에 ChevronRight. 메뉴 옆(오른쪽, 자리가 없으면 왼쪽, 양쪽 다 좁으면 항목 바로 아래에 겹쳐서)에 같은 모양의 두 번째 팝업(최소 176px). hover가 되는 기기는 올리면 열리고 벗어나면 200ms 뒤 닫힘, 터치는 눌러서 열고 닫음. 키보드는 →·Enter·Space로 열고 ←·Esc로 닫아 원래 항목으로. 열린 동안 항목은 `subtle` 바탕.
- 케밥 등 아이콘 버튼(40px) 아래 6px에 붙는다. `bg` + `line` 테두리 + lg 모서리 + overlay 그림자, 안쪽 6px, 최소 208px. 항목은 18px 아이콘(`ink-3`) + label SemiBold + (선택) 오른쪽 caption hint, md 모서리, hover·포커스 `subtle`(위험 항목은 `danger-soft`).
- 브라우저 Popover API(`popover="auto"`): 맨 위 레이어, 바깥 클릭·Esc로 닫힘. 열릴 때 오른쪽 위 모서리에서 160ms 펼침(동작 줄이기면 페이드).
- 키보드: 열리면 첫 항목에 포커스, 위/아래·Home/End 이동, Enter 실행, Tab이면 닫힘. 모달(Dialog)은 확인처럼 집중이 필요한 일에만 쓴다.

### SelectMenu (짧은 목록에서 하나 고르기)
- 브라우저 기본 select 대신 쓴다(항목이 수백 개인 시간대 목록은 예외로 기본 select). 버튼: `line-control` 테두리 md 모서리, (선택) 아이콘 + 값 + 아래 화살표(`ink-3`, 값과 6px 띄워 잘리지 않게). 크기 sm 32px(caption SemiBold, 목록 행 안), md 40px, block 48px 전체 폭(폼 필드, body 보통 굵기 `ink`).
- 목록: Menu와 같은 팝업(Popover API) — 버튼 아래 4px, 아래 공간이 모자라면 위로 펼침, 최대 320px 스크롤. 항목은 (선택) 아이콘 + 라벨 + 고른 항목에 체크, 고른 항목은 `primary-ink`. 키보드: 열리면 고른 항목에 포커스, 위/아래·Home/End, Enter·Space, Tab 닫힘.
- 쓰는 곳: 일정 추가 시트의 분류(sm), 일정 편집 시트의 날짜(block).

### Sheet (추가·편집)
- 네이티브 `<dialog>`: 모바일은 아래에서 올라오는 시트(xl 위 모서리, 최대 92dvh), md 이상은 오른쪽 440px 패널(왼쪽 모서리). 배경 `ink` 40%, 배경을 누르거나 Esc로 닫힘. 등장 280ms expo-out 24px, 동작 줄이기면 페이드.
- **일정 편집 폼 (편집 전용):** 일정 이름(필수) → 방문함 → 분류(라디오 칩 5개: 식사·관광·이동·숙소·기타, 선택은 `primary-soft` + `primary` 테두리) → 장소(+ '저장한 숙소로 설정') → 메모 → 경비 연결 상자 → 날짜(SelectMenu block, 다른 날로 옮기면 그날 맨 뒤) → 저장(primary lg 전체 폭) → '일정 지우기' ghost, 누르면 '정말 지우기' danger + 취소.
- **방문함:** 48px 체크 행(`line-control` 테두리 md 모서리, hover 테두리 `ink-3`) + 20px 체크 상자 + label SemiBold "방문함". 체크되면 행은 `primary` 테두리 + `primary-soft`, 상자는 `primary` + 흰 체크. 누르는 즉시 저장한다(저장 버튼과 따로). 체크하면 그날 앞순서의 안 간 일정도, 해제하면 뒷순서 일정도 함께 바뀌므로, 함께 바뀌는 일정이 있으면 확인 Dialog(title "방문함으로 체크할까요?" + 바뀌는 일정 목록 `subtle` 상자 + lg 확인 + ghost 취소). 실패는 아래 caption `danger-ink`. 홈은 현재 위치가 일정 근처면 자동으로 체크한다.
- **일정 추가 시트 (여러 개가 기본):** 안내 한 줄(그날 맨 뒤에 고른 순서대로) → '장소 검색 또는 일정 이름'(검색 결과 맨 아래 "‘입력한 글자’ 장소 없이 그대로 추가") → '추가할 일정 n개' 목록(번호·분류 아이콘·**제목 입력**(처음엔 장소 이름, 테두리 없는 인라인 입력 → hover `line`·focus `primary` 테두리, 비우면 장소 이름으로 되돌림)·바꾼 제목이면 아래에 핀 + 장소 이름(caption)·분류 select·빼기, 아래에 "제목을 누르면 바꿀 수 있어요" caption, 비었으면 `subtle` 안내) → 'n개 추가'(primary lg, 0개면 비활성 + "추가할 일정을 골라 주세요"). 검색을 쓸 수 없으면 '한 줄에 하나씩' textarea. 최대 30개, 한 번에 저장(일부만 들어가지 않음). 분류는 구글 장소 유형으로 미리 고르고 바꿀 수 있다.
- **장소:** 구글 지도 검색 콤보박스(우리 서버 `/api/places` 경유, 여행지 근처 우선). 고르면 이름·주소 카드 + 지우기. 검색이 설정되지 않았거나 실패하면 이름·주소 글자 입력으로 바뀐다.

### New Trip (새 여행, `/trips/new`)
- 한 칼럼(최대 576px): '여행 목록' 뒤로 가기 → headline "새 여행" → 여행지 → (여행지를 고르면) 시간대 한 줄 → 여행 이름 → 기간(DateRangeField) → '여행 만들기'(primary lg 전체 폭). 만들면 그 여행의 1일차로.
- **여행지:** 장소 검색 콤보박스를 지역만(`(regions)`) 찾게 쓴다. 고르면 이름·주소 카드 + '다시 고르기'. 여행 이름을 아직 손대지 않았으면 "{여행지} 여행"으로 채운다. 검색을 쓸 수 없으면 여행지 이름을 글자로(날씨 없음 안내).
- **시간대:** 좌표로 자동(시계 아이콘 + "시간대 일본 표준시 (Asia/Tokyo)" + '바꾸기'). 못 찾았거나 바꾸면 IANA 시간대 select와 왜 필요한지 hint.
- **검증:** '여행 만들기'를 누른 뒤부터 칸마다 오류(빨간 테두리 + danger-ink 문구). 끝나는 날이 시작보다 빠르면, 기간이 60일을 넘으면 막는다.

### Edit Trip (여행 수정, `/trips/:tripId/edit`)
- 새 여행과 같은 폼(TripForm)에 지금 값을 채운다. 뒤로 가기는 여행 이름, 제목 "여행 수정", 버튼 '저장'. 버튼 위 caption: "시작일을 옮기면 일정도 n일차를 따라 함께 옮겨져요."
- 시간대는 저장된 값을 그대로 보여 주고(다시 찾지 않음), 여행지를 다시 고르면 새로 찾는다.
- **지워지는 일정 확인 (Dialog):** 기간이 짧아져 없어지는 일차에 일정이 있으면 저장 전에 "일정 n개가 지워져요"(title) + 이유·되돌릴 수 없음 + `subtle` 목록(일차 · 날짜 / n개, tabular, hairline) → '지우고 저장'(danger lg) + '기간 다시 고르기'(ghost).

### Date Range (기간 고르기)
- **칸:** 입력칸과 같은 모양(48px, `line-control`, 달력 아이콘). 값은 tabular "12월 18일 (금) – 12월 21일 (월)" + 오른쪽 "3박 4일"(label SemiBold `ink-2`), 비었으면 `ink-3` "날짜를 골라 주세요". 브라우저 기본 date 입력은 쓰지 않는다.
- **달력 (Dialog):** "여행 기간" + 단계 안내(시작하는 날 → 끝나는 날 → 바꾸려면 다시) → 이전/다음 달 + "2026년 12월" → 요일 머리(일요일 `danger-ink`) → 날짜(40px 원형 버튼). 시작·끝은 `primary` 원 + 흰 Bold, 사이는 `primary-soft` 띠(끝점 반쪽까지 이어짐), 끝을 고르기 전에는 마우스를 올린 날까지 미리 칠한다. 오늘은 Bold 밑줄, 일요일 숫자는 `danger-ink`, 최대 기간을 넘는 날은 `ink-disabled`. 아래 hairline 위에 "기간 · n박 n일"과 '확인'(primary, 시작일만 고르면 당일).
- 키보드: 화살표 ±1일/±1주, Home/End, PageUp/PageDown 달, Enter. 각 날짜는 "2026년 12월 18일 금요일, 시작일"처럼 읽힌다.

### Date Field (날짜 하나 고르기)
- 기간 고르기와 같은 칸·달력·키보드(`src/ui/calendar.tsx`의 CalendarGrid를 함께 쓴다). 칸 값은 tabular "12월 2일 (수)", 비었으면 `ink-3` 안내. 선택 칸이면 라벨에 "(선택)", 아래 hint/오류 caption.
- 달력: 라벨 제목 + "날짜를 누르면 바로 골라져요" → 날짜를 누르면 바로 고르고 닫힌다(확인 버튼 없음). 고른 날은 `primary` 원, min/max 밖은 `ink-disabled`. 아래 hairline 위에 고른 날 + 오른쪽 '지우기'(ghost, 선택 칸이고 값이 있을 때) · '오늘'(secondary, 오늘을 고를 수 있을 때).
- 쓰는 곳: 준비 경비의 '결제일'(오늘까지).
- 시트 안에서 열면 dialog가 겹친다. Sheet·Dialog는 자기 dialog의 close·cancel만 받는다(React에서는 안쪽 dialog의 close가 바깥으로 전해져 시트까지 닫히던 문제).

### Profile (우상단 아바타 → 모달)
- **헤더 아바타:** 32px 원형(Google 프로필 사진, 없거나 못 불러오면 `primary-soft` 바탕 + `primary-ink` 이름 첫 글자). 버튼 이름 "내 프로필", hover `subtle` 원.
- **프로필 모달 (Dialog):** 모바일은 아래 시트, md 이상은 가운데 384px 카드(xl 모서리, 살짝 커지며 등장). 72px 아바타 → 이름(title Bold) → 이메일(`ink-3`) → `subtle` 가족 행(아이콘 + "가족" caption + 가족 이름 + '가족 정보 ›') → 로그아웃(ghost, 전체 폭).

### Family (가족 정보, `/family`)
- headline 제목 → 가족 이름(입력 + '저장' primary lg, 바뀌었을 때만 활성, 저장되면 success 색 "저장했어요" 2.5초) → 구성원 n명(40px 아바타 + 이름 + '나' primary 배지 + 이메일, 오른쪽 tabular 가입일, hairline 구분) → 가족 초대(안내 문구 + '초대 링크 만들기' secondary → `subtle` 상자 안에 만료 시각 라벨, 읽기 전용 링크 입력, '링크 복사' primary / '공유' secondary(Web Share 지원 시) / '새 링크 만들기' ghost).

### Home (메인)
- **상황 카드 하나가 맨 위:** 서버(`/api/home`)가 여행지 현지 시각으로 상황을 정한다. 여행 중이면 '오늘' 카드, 여행 전이면 '다가오는 여행' 카드, 여행이 없으면 EmptyState. 카드는 xl 모서리 + `line` 테두리, 안쪽 20px. 카드 그리드·대시보드 타일로 늘리지 않는다.
- **카드 머리:** 여행 이름(title Bold, 누르면 그 여행의 일정 화면) 아래 tabular `ink-3` 메타("2일차 / 4일 · 12월 5일 토요일"). 해외면 시계 아이콘 + "현지 13:48 · 한국보다 8시간 느림". 날씨는 머리에 두지 않고 아래 각 화면의 시간별 날씨로 보인다. 머리 아래 hairline으로 본문을 나눈다.
- **여행 중 본문은 세 가지 중 하나** (고르는 규칙은 shared의 `pickHomeMode`):
  - **오늘 미리보기** (그날 첫 일정을 방문하기 전): subtitle "오늘 미리보기" → 시간별 날씨 → AI 요약(관광 일정이 있을 때) → '첫 일정' 상자(숙소가 아닌 첫 일정 + 길찾기) → 접어 둔 '오늘 일정 모두 보기 (n)'(ChevronDown, label SemiBold `ink-3`, 펼치면 번호·제목 목록).
  - **오늘 일정** (첫 방문 뒤): subtitle "오늘 일정" → 시간별 날씨 → 현재 위치로 고른 '진행 중'·'다음 일정' 상자(Itinerary Row의 홈 상태). 진행 중이 없으면 "이동 중 · {앞 일정}에서 출발"(label `ink-3`), 다음이 없으면 "오늘 남은 일정이 없어요." 위치를 켜기 전에는 secondary sm '내 위치로 지금 일정 보기'(LocateFixed) + 오늘 일정 전체 목록, 거부·실패면 이유를 label `ink-3`으로 말하고 전체 목록. 오차가 크면 caption으로 알린다. 아래 '오늘 일정 모두 보기' 펼치기(진행 중 일정은 `primary-soft`로 강조). 위치가 일정 근처면 방문함을 자동 체크한다.
  - **오늘 마무리** (오늘 일정을 다 돌았거나, 위치가 없으면 20시부터): subtitle "오늘 마무리" → '숙소로 길찾기'(primary md 전체 폭, 숙소 이름은 보이지 않고 화면 읽기에만) → '오늘 쓴 돈'(secondary 전체 폭) → hairline 아래 '내일 미리보기'(오늘 미리보기와 같은 모양, 첫 일정 상자 없이). 마지막 날이면 "여행 마지막 날이에요. 오늘 일정을 모두 마쳤어요."
  - 오늘 마무리가 아니면 카드 맨 아래에 링크 행 "오늘 쓴 돈 · n원 · m건"(없으면 "기록하기") → 오늘 경비.
- **시간별 날씨 (`/api/trips/:id/weather/hourly`, Google Weather API를 서버가 대신 호출):** label SemiBold `ink-2` 제목("오늘 여행지 날씨") 아래 가로 스크롤 줄(snap). 1시간 칸마다 최소 56px `subtle` md 상자: "13시"(caption tabular `ink-3`) → 20px 날씨 아이콘 `ink-2` → 기온(label SemiBold tabular `ink`) → 강수 확률(caption tabular, 50% 이상이면 SemiBold `primary-ink`, 아니면 `ink-3`). 오늘은 지금부터 남은 시간만. 불러오는 중은 스켈레톤, 못 받으면 그리지 않는다.
- **AI 요약 (`/api/trips/:id/days/:date/summary`):** md 모서리 `ai-soft` 상자, 안쪽 12/16px. 위에 Sparkles 14px + "AI 요약"(caption SemiBold `ai`), 아래 요약(body `ink`). 만드는 중이면 같은 상자에 "AI가 오늘 일정을 요약하는 중이에요" + 두 줄 스켈레톤. 요약이 없거나 실패하면 그리지 않는다.
- **여행 전:** 제목 + 기간·박수 메타, 오른쪽 D-day(headline, `ink` — 보라로 강조하지 않는다). 해외면 현지 시각 줄. 출발 전날 20시 이후에는 '내일 미리보기 · 1일차'. '일정 채우기' 줄 오른쪽에 빈 날 warning 배지(모두 채웠으면 success "모든 날 일정 있음"). 여행 준비 경비로 가는 줄. 날씨는 기간 중 예보가 있는 날을 타일 없이 한 줄(hairline 구분). 예보가 없으면(출발 10일보다 전) 날씨 영역을 숨기고 요청도 하지 않는다.
- **나머지는 한 줄:** '새 여행 만들기'는 ghost 한 줄 행(+ 아이콘), 지난 여행은 '여행' 탭 안내 문구로만.
- **상태:** 불러오는 중은 카드 모양 스켈레톤, 실패는 danger Notice + '다시 시도', 401이면 `/login`으로.

### Notices · Empty State
- **Notice:** 화면 안에 놓이는 안내. md 모서리, 안쪽 12/16px, 20px 아이콘 + label SemiBold 제목 + label 본문, 필요하면 오른쪽에 버튼. 톤은 info(primary-soft) / success / warning / danger(`role="alert"`) / ai(ai-soft, 반짝이 아이콘).
- **Empty State:** 가운데 정렬, 48px `subtle` 아이콘 타일(lg 모서리), subtitle 제목, 32ch label 설명(채우는 방법을 알려 준다), 그 아래 버튼.

### Logo
- **이름:** Tripin(트리핀, trip + pin). 화면 글자로 쓸 때는 첫 글자만 대문자 "Tripin", 로고에서는 소문자 "tripin".
- **글자 로고** (`/brand/wordmark.svg`): Pretendard Bold 윤곽선, `ink` 글자, 두 번째 i의 점 대신 `primary` 핀(안쪽 구멍). 앱 헤더에서 높이 24px, 최소 20px.
- **심볼** (`/brand/symbol.svg`, 파비콘): `primary` 둥근 타일(512 기준 모서리 116) 위 흰 핀 + 흰 i 기둥. 16px까지 쓴다.
- **홈 화면 아이콘:** 모서리 없는 정사각 심볼(`/brand/symbol-square.svg`)에서 렌더링한 PNG. iOS `/apple-touch-icon.png`(180), 안드로이드 manifest `/brand/icon-192.png`·`icon-512.png`(maskable, 핀-i는 안전 영역 80% 안). 모서리는 OS가 깎는다.
- **시작 화면(스플래시):** 흰 바탕, 심볼 88pt를 세로 46% 지점 가운데, 글자 로고 높이 22pt를 아래에서 56pt(+안전 영역). 세 곳이 같은 배치: iOS `apple-touch-startup-image`(`/splash/`, 세로 기기 16종), 안드로이드는 manifest(`background_color` 흰색 + 512 아이콘)로 자동 생성, 앱 JS가 뜨기 전 `index.html`의 `.boot`.
- **심볼 + 글자** (`/brand/logo.svg`): 이름을 처음 보여 주는 화면(로그인, 소개)에서.
- **하지 않기:** 색 바꾸기, 늘이기·기울이기, 핀을 다른 글자로 옮기기, 사진 위에 바로 올리기.

## Do's and Don'ts

### Do:
- **Do** 색은 `src/index.css`의 토큰 이름(`bg-subtle`, `text-ink-3`, `bg-primary-soft`)으로만 쓴다.
- **Do** 일정은 카드 묶음이 아니라 평평한 행 목록으로, 순서 번호를 맨 앞에 tabular로 둔다.
- **Do** 상태는 옅은 틴트(`primary-soft`, `ai-soft`)와 배지로 표시한다. 진한 바탕 배지(strong)는 '진행 중' 하나뿐이다.
- **Do** AI가 만든 내용은 `ai-soft` 틴트와 `ai` 표식으로 사람이 쓴 내용과 구분되게 한다.
- **Do** 영역마다 primary 버튼은 하나로 둔다. 나머지는 secondary나 ghost.
- **Do** 필드 라벨은 항상 입력칸 위에 보이게 두고, 오류 문구는 고치는 방법까지 말한다.
- **Do** 안내와 오류는 화면 안의 Notice로 보여 준다.

### Don't:
- **Don't** Tailwind 기본 팔레트(slate, sky, gray 등)나 임의의 hex를 쓰지 않는다. 기본 팔레트는 비워져 있다.
- **Don't** `primary` 보라(진한 보라, 연보라 모두)를 장식, 제목, 일반 강조에 쓰지 않는다.
- **Don't** 청록(`ai`, `ai-soft`)을 AI와 관계없는 내용에 쓰지 않는다.
- **Don't** 목록 행, 입력칸, 탭, 버튼에 그림자를 넣지 않는다. 그림자는 raised/overlay 두 가지뿐이다.
- **Don't** 두 번째 서체를 들이지 않는다. 위계는 Pretendard의 굵기와 색 단계로 만든다.
- **Don't** 안내나 오류를 모달로 띄우지 않는다.
