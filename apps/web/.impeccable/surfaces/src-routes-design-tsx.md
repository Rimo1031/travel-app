---
version: 1
slug: "src-routes-design-tsx"
primary_target: "src/routes/design.tsx"
related_targets: []
---

# 디자인 시스템 기준 화면 (/design)

Scope: apps/web 전체의 시각 언어를 정하는 기준 화면. 토큰·컴포넌트 카탈로그와, 그것을 실제 화면(하루 일정 + AI 비서 채팅)에 조립한 예시를 함께 보여 준다.
Mode: Operate.
Audience/job: 가족 구성원(성인). 데스크톱에서 일정 편집, 모바일에서 오늘·다음 일정 확인, AI 비서에게 일정 수정 요청.
Constraints: Tailwind v4 @theme 토큰, React 컴포넌트, 한국어 UI, WCAG 2.2 AA. 예시 데이터는 합성(샘플)임을 표시.
Quality bar: 트리플/마이리얼트립, 토스 수준의 완성도 (사용자 지정).

## Direction contract

THESIS: 카테고리 표준(사용자가 결정 페이지에서 직접 선택)을 정공법으로. 흰 바탕 + 하나의 보라 포인트, 카드보다 목록, 시각이 앞서는 일정 행. 장식·말장난 없이 토스 수준의 여백과 타이포 정밀도로 승부한다.
OWN-WORLD: 차가운 회색 중립 단계(바탕 흰색, 보조면 연회색) + 단일 보라 포인트(진한 보라는 주요 동작·선택, 연보라는 '지금' 행·보조 면). 상태색 성공/주의/위험, AI가 바꾼 내용 표시용 청록 틴트 하나. (사용자 요청으로 파랑→보라, AI 표시 보라→청록 변경) Pretendard 단일 서체, 시각은 tabular-nums. 모서리 12–16px, 그림자는 떠 있는 요소에만.
STORY: 방문자는 '오늘 지금 무엇을 하는지'를 첫눈에 찾고, 날짜를 바꿔 일정을 훑고, AI 비서에게 수정을 요청한 뒤 무엇이 바뀌었는지 확인한다.
FIRST VIEWPORT: 데스크톱 /design 첫 화면은 시스템 이름과 짧은 설명 아래에 조립 예시가 바로 온다: 왼쪽 날짜 탭과 하루 일정 목록(시각 | 제목·장소 | 상태 배지, 진행 중 항목은 연보라 틴트), 오른쪽 AI 비서 패널(대화 + 변경 내역 카드 + 입력창). 토큰과 컴포넌트 카탈로그는 그 아래에 이어진다. 주요 동작은 '일정 추가' 버튼(보라, 일정 목록 헤더 오른쪽).
FORM: canon (category standard), user-selected via the decision page's standing exit; seed:b646a773e41777b5. 품질 기준: 트리플/마이리얼트립, 토스.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
