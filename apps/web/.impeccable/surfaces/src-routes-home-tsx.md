---
version: 1
slug: "src-routes-home-tsx"
primary_target: "src/routes/home.tsx"
related_targets: []
---

# 메인 화면 (/)

Scope: 로그인 후 첫 화면. Mode: Operate.
Job: 여행 중에는 지금·다음 일정을 바로 확인, 여행 전에는 다가오는 여행과 준비 상태 확인, 여행이 없으면 첫 여행 만들기.
Content (사용자 선별): 상황별 맨 위 카드(여행 중: 오늘 지금·다음 일정 / 여행 전: 다가오는 여행 + D-day·준비 상태 / 없음: 첫 여행 만들기), 날씨(여행지, 외부 API 미정), 새 여행 만들기.
Excluded (사용자 결정): 여행 목록·지난 여행은 메인에 두지 않고 '일정' 탭에서. 최근 변경, AI 비서 입력, 가족 구성원은 메인에 없음.
Constraints: 서버 API 없음 → 화면은 HomeView 모델을 받고, 지금은 샘플(?state=now|before|none, 샘플 표시).

## Direction contract

THESIS: 메인은 '지금 무엇을 하나'에 한 화면을 쓴다. 카드 그리드·대시보드 타일 대신 상황 카드 하나가 맨 위를 차지하고, 나머지는 한 줄 링크로.
OWN-WORLD: DESIGN.md 그대로 — 흰 바탕, 진한 보라는 주요 동작·지금, 연보라는 '지금' 면, 청록은 AI, Pretendard, 시각 tabular.
STORY: 여행 중이면 지금 일정과 다음 일정까지 남은 시간을 읽고 오늘 일정으로 들어간다. 여행 전이면 D-day와 빈 날을 보고 일정을 채우러 간다.
FIRST VIEWPORT: 모바일 기준 헤더 아래 바로 상황 카드(여행 이름·n일차·날씨 칩 / 연보라 '지금' 블록 / '다음' 행과 남은 시간 / 오늘 일정 전체 보기). 그 아래 '새 여행 만들기' secondary 버튼.
FORM: established world, surface built directly from the user's content selection (no surface roll: precisely specified by the user's answers); seed: none (pinned) — "상황에 따라 맨 위가 바뀜", "다가오는 여행 + D-day, 오늘·다음 일정, 새 여행 만들기, 날씨".
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
