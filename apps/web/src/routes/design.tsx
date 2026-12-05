import { CalendarPlus, Ellipsis, MapPinned, Plus, RefreshCw, Share2, Trash2 } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Button, IconButton } from "../ui/button.tsx";
import { type ChangeEntry, ChangeSummary, ChatComposer, MessageBubble } from "../ui/chat.tsx";
import { cn } from "../ui/cn.ts";
import { Badge, EmptyState, Notice, Skeleton } from "../ui/feedback.tsx";
import { Select, TextArea, TextField } from "../ui/field.tsx";
import { type ItineraryItemView, ItineraryList, ItineraryRow } from "../ui/itinerary.tsx";
import { DayTabs } from "../ui/tabs.tsx";

/* ── 샘플 데이터 (합성) ───────────────────────────────────────────── */

const days = [
  { id: "d1", label: "1일차", sublabel: "3.1 월" },
  { id: "d2", label: "2일차", sublabel: "3.2 화" },
  { id: "d3", label: "3일차", sublabel: "3.3 수" },
  { id: "d4", label: "4일차", sublabel: "3.4 목" },
];

const dayTitles: Record<string, string> = {
  d1: "3월 1일 월요일",
  d2: "3월 2일 화요일 · 오늘",
  d3: "3월 3일 수요일",
  d4: "3월 4일 목요일",
};

const itemsByDay: Record<string, ItineraryItemView[]> = {
  d1: [
    {
      id: "1a",
      time: "10:30",
      title: "제주공항 도착",
      place: "제주국제공항 1층 렌터카 셔틀",
      status: "done",
    },
    { id: "1b", time: "12:00", title: "점심 · 고기국수", place: "자매국수 본점", status: "done" },
    {
      id: "1c",
      time: "15:00",
      title: "숙소 체크인",
      place: "애월 해안 펜션",
      memo: "현관 비밀번호는 문자로 옴",
      status: "done",
    },
  ],
  d2: [
    {
      id: "2a",
      time: "08:30",
      title: "아침 · 전복죽",
      place: "애월 해안 펜션 근처",
      status: "done",
    },
    {
      id: "2b",
      time: "10:00",
      title: "한림공원",
      place: "제주시 한림읍 한림로 300",
      memo: "입장권 4인 현장 구매",
      status: "now",
    },
    {
      id: "2c",
      time: "13:00",
      title: "점심 · 협재 해변 카페",
      place: "협재해수욕장",
      status: "next",
    },
    {
      id: "2d",
      time: "15:30",
      title: "오설록 티뮤지엄",
      place: "서귀포시 안덕면",
      changedByAi: true,
      status: "upcoming",
    },
    {
      id: "2e",
      time: "19:00",
      title: "저녁 · 흑돼지",
      place: "애월 흑돼지 거리",
      status: "upcoming",
      changedByAi: true,
    },
  ],
  d3: [],
  d4: [
    {
      id: "4a",
      time: "16:40",
      title: "제주공항 출발",
      place: "제주국제공항 3층 출발장",
      status: "upcoming",
    },
  ],
};

const aiChanges: ChangeEntry[] = [
  { kind: "changed", text: "저녁 · 흑돼지", detail: "18:00 → 19:00" },
  { kind: "added", text: "오설록 티뮤지엄", detail: "15:30, 서귀포시 안덕면" },
  { kind: "removed", text: "카멜리아힐" },
];

/* ── 페이지 ──────────────────────────────────────────────────────── */

export function DesignPage() {
  return (
    <div className="mx-auto max-w-6xl px-5 pt-10 pb-24 md:px-8">
      <header className="max-w-2xl">
        <h1 className="text-display font-bold text-ink">디자인 시스템</h1>
        <p className="mt-2 text-body text-ink-2">
          Tripin(트리핀)의 로고, 화면 규칙, 컴포넌트입니다. 아래 일정과 대화는 모두 샘플
          데이터입니다.
        </p>
      </header>

      <AssembledExample />

      <Section
        title="로고"
        description="trip + pin. 글자 로고의 두 번째 i 점을 핀으로 바꿨고, 심볼은 그 i를 그대로 타일에 올렸습니다."
      >
        <BrandShowcase />
      </Section>

      <Section
        title="색"
        description="흰 바탕과 차가운 회색 위에 보라 하나. 진한 보라는 주요 동작과 선택에, 연보라는 지금 진행 중인 일정과 보조 버튼에 씁니다. AI가 바꾼 내용은 청록으로 구분합니다."
      >
        <ColorTokens />
      </Section>

      <Section
        title="글자"
        description="Pretendard 한 가지 서체로 모든 위계를 만듭니다. 시각과 날짜는 고정폭 숫자(tabular)로 정렬합니다."
      >
        <TypeScale />
      </Section>

      <Section
        title="모서리와 그림자"
        description="그림자는 떠 있는 요소(변경 내역, 팝오버, 시트)에만 씁니다. 목록 행과 입력칸은 평평합니다."
      >
        <Shape />
      </Section>

      <Section
        title="버튼"
        description="한 영역에 primary 버튼은 하나. 모바일 하단 고정 버튼은 lg, 목록 헤더·툴바는 md나 sm을 씁니다."
      >
        <Buttons />
      </Section>

      <Section
        title="입력"
        description="라벨은 항상 위에 보입니다. 오류 문구는 무엇이 틀렸고 어떻게 고치는지 말합니다."
      >
        <Fields />
      </Section>

      <Section
        title="상태 표시"
        description="배지는 일정의 시간상 상태와 AI 수정 여부를 나타냅니다. 안내 문구는 화면 안에 놓고, 모달로 띄우지 않습니다."
      >
        <StatusShowcase />
      </Section>

      <Section
        title="불러오는 중 · 빈 화면"
        description="로딩은 실제 행 모양의 스켈레톤으로, 빈 화면은 채우는 방법을 알려 줍니다."
      >
        <LoadingAndEmpty />
      </Section>
    </div>
  );
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="mt-20 border-t border-line pt-10">
      <h2 className="text-headline font-bold text-ink">{title}</h2>
      <p className="mt-1.5 max-w-2xl text-body text-ink-2">{description}</p>
      <div className="mt-8">{children}</div>
    </section>
  );
}

/* ── 조립 예시: 하루 일정 + AI 비서 ──────────────────────────────── */

/** 처음부터 있던 샘플 대화 수. 그 뒤에 보낸 메시지만 올라앉는 애니메이션을 받는다. */
const initialMessageCount = 2;

function AssembledExample() {
  const [day, setDay] = useState("d2");
  const [flash, setFlash] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const viewChanges = () => {
    setDay("d2");
    setFlash((n) => n + 1);
    requestAnimationFrame(() => {
      // 바뀐 행이 이미 화면에 보이면 스크롤하지 않는다 (헤더 56px 아래부터 '보임')
      const rows = listRef.current?.querySelectorAll("[data-ai-changed]");
      const first = rows?.[0];
      const last = rows?.[rows.length - 1];
      if (!first || !last) return;
      const visible =
        first.getBoundingClientRect().top >= 56 &&
        last.getBoundingClientRect().bottom <= window.innerHeight;
      if (visible) return;
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      first.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
    });
  };
  const [messages, setMessages] = useState<
    Array<{ id: number; from: "me" | "assistant"; text: string; time: string }>
  >([
    {
      id: 0,
      from: "me",
      text: "오늘 저녁 한 시간 늦추고, 카멜리아힐 대신 오설록 넣어 줘",
      time: "09:42",
    },
    { id: 1, from: "assistant", text: "오늘(3월 2일) 일정을 이렇게 바꿨어요.", time: "09:42" },
  ]);
  const [added, setAdded] = useState<Record<string, ItineraryItemView[]>>({});
  const items = [...(itemsByDay[day] ?? []), ...(added[day] ?? [])];
  const addItem = () =>
    setAdded((prev) => {
      const list = prev[day] ?? [];
      const item: ItineraryItemView = {
        id: `${day}-new-${list.length}`,
        title: "새 일정",
        memo: "시간과 장소를 정해 주세요",
        status: "upcoming",
      };
      return { ...prev, [day]: [...list, item] };
    });

  return (
    <div className="mt-10 grid overflow-hidden rounded-xl border border-line lg:grid-cols-[minmax(0,1fr)_400px]">
      {/* 일정 */}
      <section aria-labelledby="ex-trip-title" className="min-w-0 p-5 md:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="ex-trip-title" className="text-title font-bold text-ink">
              제주 가족여행
            </h2>
            <p className="tabular mt-0.5 text-label text-ink-3">2027. 3. 1 – 3. 4 · 4명</p>
          </div>
          <div className="flex shrink-0 gap-1">
            <IconButton label="지도에서 보기" icon={MapPinned} />
            <IconButton label="공유" icon={Share2} />
            <IconButton label="더 보기" icon={Ellipsis} />
          </div>
        </div>

        <div className="mt-5">
          <DayTabs tabs={days} value={day} onChange={setDay} idPrefix="ex" label="여행 날짜" />
        </div>

        <div
          id={`ex-panel-${day}`}
          role="tabpanel"
          aria-labelledby={`ex-tab-${day}`}
          className="mt-6"
          ref={listRef}
        >
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 className="text-subtitle font-semibold text-ink">{dayTitles[day]}</h3>
            <Button icon={Plus} size="md" onClick={addItem}>
              일정 추가
            </Button>
          </div>
          {items.length > 0 ? (
            <div key={day} className="animate-enter">
              <ItineraryList label={`${dayTitles[day]} 일정`}>
                {items.map((item) => (
                  <ItineraryRow key={item.id} item={item} flash={flash} onSelect={() => {}} />
                ))}
              </ItineraryList>
            </div>
          ) : (
            <EmptyState
              icon={<CalendarPlus size={24} aria-hidden />}
              title="이 날은 아직 일정이 없어요"
              description="직접 추가하거나, AI 비서에게 '3일차에 우도 일정 넣어 줘'처럼 말해 보세요."
              action={
                <Button variant="secondary" icon={Plus} onClick={addItem}>
                  일정 추가
                </Button>
              }
            />
          )}
        </div>
      </section>

      {/* AI 비서 */}
      <section
        aria-labelledby="ex-chat-title"
        className="flex min-h-[560px] flex-col border-t border-line bg-subtle lg:border-t-0 lg:border-l"
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 id="ex-chat-title" className="text-subtitle font-semibold text-ink">
            AI 비서
          </h2>
          <Badge tone="ai">일정 수정 가능</Badge>
        </div>
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-5 py-5" aria-live="polite">
          {messages.map((m, i) => (
            <div
              key={m.id}
              className={cn("flex flex-col gap-3", i >= initialMessageCount && "animate-enter")}
            >
              <MessageBubble from={m.from} time={m.time}>
                {m.text}
              </MessageBubble>
              {i === 1 && (
                <ChangeSummary
                  title="오늘 일정 3건 변경"
                  entries={aiChanges}
                  onView={viewChanges}
                  onUndo={() => {}}
                />
              )}
            </div>
          ))}
        </div>
        <div className="border-t border-line p-3">
          <ChatComposer
            onSend={(text) =>
              setMessages((prev) => [
                ...prev,
                { id: prev.length, from: "me", text, time: "09:45" },
                {
                  id: prev.length + 1,
                  from: "assistant",
                  text: "샘플 화면이라 실제로 일정을 바꾸지는 않아요.",
                  time: "09:45",
                },
              ])
            }
          />
        </div>
      </section>
    </div>
  );
}

/* ── 로고 ─────────────────────────────────────────────────────────── */

function BrandShowcase() {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="flex flex-col gap-6">
        <figure className="flex min-h-48 items-center justify-center rounded-xl border border-line p-10">
          <img src="/brand/logo.svg" alt="Tripin 로고 (심볼과 글자)" className="h-20 w-auto" />
        </figure>
        <div className="grid gap-6 sm:grid-cols-2">
          <figure className="flex min-h-36 items-center justify-center rounded-xl border border-line p-8">
            <img src="/brand/wordmark.svg" alt="Tripin 글자 로고" className="h-12 w-auto" />
          </figure>
          <figure className="flex min-h-36 items-center justify-center gap-6 rounded-xl bg-ink p-8">
            <img src="/brand/symbol.svg" alt="Tripin 심볼" className="size-20" />
            <img src="/brand/symbol.svg" alt="" className="size-10" />
            <img src="/brand/symbol.svg" alt="" className="size-6" />
          </figure>
        </div>
      </div>
      <ul className="flex flex-col divide-y divide-line border-y border-line text-label">
        <li className="py-4">
          <p className="font-semibold text-ink">글자 로고</p>
          <p className="mt-0.5 text-ink-3">
            헤더 등 앱 안. 높이 20px 이상. 파일: /brand/wordmark.svg
          </p>
        </li>
        <li className="py-4">
          <p className="font-semibold text-ink">심볼</p>
          <p className="mt-0.5 text-ink-3">
            파비콘, 홈 화면 아이콘, 공유 이미지. 16px까지. 파일: /brand/symbol.svg
          </p>
        </li>
        <li className="py-4">
          <p className="font-semibold text-ink">심볼 + 글자</p>
          <p className="mt-0.5 text-ink-3">
            로그인·소개 화면처럼 이름을 처음 보여 줄 때. 파일: /brand/logo.svg
          </p>
        </li>
        <li className="py-4">
          <p className="font-semibold text-ink">하지 않기</p>
          <p className="mt-0.5 text-ink-3">
            색 바꾸기, 늘이기·기울이기, 핀을 다른 글자로 옮기기, 사진 위에 바로 올리기.
          </p>
        </li>
      </ul>
    </div>
  );
}

/* ── 토큰 ─────────────────────────────────────────────────────────── */

type Swatch = { name: string; value: string; use: string; dark?: boolean };

const colorGroups: Array<{ title: string; swatches: Swatch[] }> = [
  {
    title: "중립",
    swatches: [
      { name: "bg", value: "#ffffff", use: "기본 바탕" },
      { name: "subtle", value: "#f3f5f7", use: "보조 면, 사이드 패널" },
      { name: "muted", value: "#e9ecef", use: "눌림, 스켈레톤" },
      { name: "line", value: "#e5e8eb", use: "구분선, 카드 테두리" },
      { name: "line-control", value: "#848e9b", use: "입력칸 테두리", dark: true },
      { name: "ink-3", value: "#636d7b", use: "보조 글자", dark: true },
      { name: "ink-2", value: "#4e5968", use: "본문 보조", dark: true },
      { name: "ink", value: "#191f28", use: "본문, 제목", dark: true },
    ],
  },
  {
    title: "포인트",
    swatches: [
      { name: "primary", value: "#6b4ce6", use: "주요 동작, 선택", dark: true },
      { name: "primary-soft", value: "#f1edfe", use: "진행 중 행, 보조 버튼" },
      { name: "primary-ink", value: "#5432c8", use: "연보라 위 글자", dark: true },
    ],
  },
  {
    title: "상태 · AI",
    swatches: [
      { name: "success", value: "#0f7a54", use: "완료·성공 안내", dark: true },
      { name: "warning", value: "#a35200", use: "주의", dark: true },
      { name: "danger", value: "#d43f17", use: "삭제, 오류", dark: true },
      { name: "ai", value: "#0b7a75", use: "AI가 바꾼 내용", dark: true },
      { name: "ai-soft", value: "#e3f5f3", use: "AI 수정 행 바탕" },
    ],
  },
];

function ColorTokens() {
  return (
    <div className="flex flex-col gap-8">
      {colorGroups.map((g) => (
        <div key={g.title}>
          <h3 className="mb-3 text-label font-semibold text-ink-2">{g.title}</h3>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3 lg:grid-cols-8">
            {g.swatches.map((s) => (
              <li key={s.name}>
                <div
                  className="h-16 rounded-md border border-line"
                  style={{ backgroundColor: s.value }}
                  aria-hidden
                />
                <p className="mt-2 text-label font-semibold text-ink">{s.name}</p>
                <p className="tabular text-caption text-ink-3 uppercase">{s.value}</p>
                <p className="text-caption text-ink-3">{s.use}</p>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

const typeSteps = [
  {
    cls: "text-display font-bold",
    name: "display",
    spec: "28 / 36 · Bold",
    sample: "제주 가족여행",
  },
  {
    cls: "text-headline font-bold",
    name: "headline",
    spec: "24 / 32 · Bold",
    sample: "3월 2일 화요일",
  },
  { cls: "text-title font-bold", name: "title", spec: "20 / 28 · Bold", sample: "오늘의 일정" },
  {
    cls: "text-subtitle font-semibold",
    name: "subtitle",
    spec: "18 / 26 · SemiBold",
    sample: "AI 비서",
  },
  {
    cls: "text-body",
    name: "body",
    spec: "16 / 24 · Regular",
    sample: "입장권은 현장에서 4인 구매합니다.",
  },
  {
    cls: "text-label font-medium",
    name: "label",
    spec: "14 / 20 · Medium",
    sample: "제주시 한림읍 한림로 300",
  },
  {
    cls: "text-caption",
    name: "caption",
    spec: "13 / 18 · Regular",
    sample: "09:42 · 마지막 수정",
  },
];

function TypeScale() {
  return (
    <dl className="divide-y divide-line border-y border-line">
      {typeSteps.map((t) => (
        <div
          key={t.name}
          className="grid grid-cols-[96px_minmax(0,1fr)] items-baseline gap-4 py-4 sm:grid-cols-[120px_160px_minmax(0,1fr)]"
        >
          <dt className="text-label font-semibold text-ink">{t.name}</dt>
          <dd className="tabular hidden text-caption text-ink-3 sm:block">{t.spec}</dd>
          <dd className={`${t.cls} truncate text-ink`}>{t.sample}</dd>
        </div>
      ))}
      <div className="grid grid-cols-[96px_minmax(0,1fr)] items-baseline gap-4 py-4 sm:grid-cols-[120px_160px_minmax(0,1fr)]">
        <dt className="text-label font-semibold text-ink">tabular</dt>
        <dd className="hidden text-caption text-ink-3 sm:block">시각·날짜·금액</dd>
        <dd className="tabular text-body text-ink">08:30 · 10:00 · 13:00 · 19:00</dd>
      </div>
    </dl>
  );
}

function Shape() {
  const radii = [
    { name: "sm", px: "8px", cls: "rounded-sm", use: "배지, 작은 버튼" },
    { name: "md", px: "12px", cls: "rounded-md", use: "버튼, 입력, 목록 행" },
    { name: "lg", px: "16px", cls: "rounded-lg", use: "떠 있는 카드" },
    { name: "xl", px: "20px", cls: "rounded-xl", use: "말풍선, 큰 컨테이너" },
  ];
  return (
    <div className="grid gap-10 lg:grid-cols-2">
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {radii.map((r) => (
          <li key={r.name}>
            <div className={`h-16 border border-line-strong bg-subtle ${r.cls}`} aria-hidden />
            <p className="mt-2 text-label font-semibold text-ink">
              {r.name} <span className="tabular font-normal text-ink-3">{r.px}</span>
            </p>
            <p className="text-caption text-ink-3">{r.use}</p>
          </li>
        ))}
      </ul>
      <ul className="grid grid-cols-2 gap-6 rounded-lg bg-subtle p-6">
        <li>
          <div className="h-16 rounded-lg bg-bg shadow-raised" aria-hidden />
          <p className="mt-3 text-label font-semibold text-ink">raised</p>
          <p className="text-caption text-ink-3">변경 내역, 카드</p>
        </li>
        <li>
          <div className="h-16 rounded-lg bg-bg shadow-overlay" aria-hidden />
          <p className="mt-3 text-label font-semibold text-ink">overlay</p>
          <p className="text-caption text-ink-3">팝오버, 바텀시트</p>
        </li>
      </ul>
    </div>
  );
}

/* ── 컴포넌트 ─────────────────────────────────────────────────────── */

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-3 py-5 sm:grid-cols-[120px_minmax(0,1fr)] sm:items-center">
      <p className="text-label font-semibold text-ink-2">{label}</p>
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </div>
  );
}

function Buttons() {
  const [saving, setSaving] = useState(false);
  return (
    <div className="divide-y divide-line border-y border-line">
      <Row label="종류">
        <Button>저장</Button>
        <Button variant="secondary">일정에서 보기</Button>
        <Button variant="ghost">취소</Button>
        <Button variant="danger" icon={Trash2}>
          삭제
        </Button>
      </Row>
      <Row label="크기">
        <Button size="sm">sm 32</Button>
        <Button size="md">md 40</Button>
        <Button size="lg">lg 48</Button>
      </Row>
      <Row label="상태">
        <Button
          loading={saving}
          onClick={() => {
            setSaving(true);
            setTimeout(() => setSaving(false), 1500);
          }}
        >
          {saving ? "저장 중" : "눌러서 로딩 보기"}
        </Button>
        <Button disabled>비활성</Button>
        <Button variant="secondary" disabled>
          비활성
        </Button>
      </Row>
      <Row label="아이콘 버튼">
        <IconButton label="새로고침" icon={RefreshCw} />
        <IconButton label="일정 추가" icon={Plus} variant="secondary" />
        <IconButton label="공유" icon={Share2} size="sm" />
      </Row>
      <Row label="모바일 하단">
        <div className="w-full max-w-sm">
          <Button size="lg" block>
            일정 저장
          </Button>
        </div>
      </Row>
    </div>
  );
}

function Fields() {
  return (
    <div className="grid max-w-3xl gap-x-6 gap-y-6 md:grid-cols-2">
      <TextField label="일정 이름" placeholder="예: 한림공원" defaultValue="한림공원" />
      <TextField label="시작 시각" type="time" defaultValue="10:00" className="tabular" />
      <TextField
        label="장소"
        optional
        placeholder="주소나 가게 이름"
        hint="지도 검색에 그대로 씁니다."
      />
      <TextField
        label="날짜"
        defaultValue="2027-03-07"
        error="여행 기간(3월 1일–4일) 밖의 날짜예요. 기간 안에서 골라 주세요."
      />
      <Select label="날짜 선택" defaultValue="d2">
        {days.map((d) => (
          <option key={d.id} value={d.id}>
            {d.label} ({d.sublabel})
          </option>
        ))}
      </Select>
      <TextField label="예약 번호" disabled defaultValue="JJ-20270302-118" />
      <div className="md:col-span-2">
        <TextArea
          label="메모"
          optional
          placeholder="가족에게 남길 메모"
          defaultValue="입장권 4인 현장 구매"
        />
      </div>
    </div>
  );
}

function StatusShowcase() {
  return (
    <div className="grid gap-10 lg:grid-cols-2">
      <div className="divide-y divide-line border-y border-line">
        <Row label="일정 상태">
          <Badge tone="neutral">완료</Badge>
          <Badge tone="strong">진행 중</Badge>
          <Badge tone="primary">다음</Badge>
        </Row>
        <Row label="기타">
          <Badge tone="ai">AI 수정</Badge>
          <Badge tone="warning">예약 필요</Badge>
          <Badge tone="danger">취소됨</Badge>
        </Row>
      </div>
      <div className="flex flex-col gap-3">
        <Notice tone="ai" title="AI 비서가 일정 3건을 바꿨어요">
          바뀐 항목은 청록색으로 표시됩니다.
        </Notice>
        <Notice tone="warning" title="오설록 티뮤지엄은 17:00에 입장 마감이에요">
          15:30 도착이면 관람 시간이 1시간 반 정도예요.
        </Notice>
        <Notice
          tone="danger"
          title="일정을 저장하지 못했어요"
          action={
            <Button size="sm" variant="ghost">
              다시 시도
            </Button>
          }
        >
          인터넷 연결을 확인한 뒤 다시 시도해 주세요.
        </Notice>
      </div>
    </div>
  );
}

/** 스켈레톤 견본은 계속 깜빡이므로, 화면 밖에 있을 때는 멈춘다. */
function useInView<T extends Element>() {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setInView(entry?.isIntersecting ?? false));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, inView] as const;
}

function LoadingAndEmpty() {
  const [ref, inView] = useInView<HTMLDivElement>();
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div
        ref={ref}
        className={cn(
          "rounded-xl border border-line p-5",
          !inView && "[&_.animate-skeleton]:animate-none",
        )}
        aria-label="일정 불러오는 중"
        role="status"
      >
        <span className="sr-only">일정을 불러오는 중입니다</span>
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-start gap-4 px-4 py-3.5">
            <Skeleton className="h-5 w-12" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-line">
        <EmptyState
          icon={<CalendarPlus size={24} aria-hidden />}
          title="아직 여행이 없어요"
          description="여행 이름과 날짜만 정하면 날짜별 일정표가 만들어져요."
          action={<Button icon={Plus}>새 여행 만들기</Button>}
        />
      </div>
    </div>
  );
}
