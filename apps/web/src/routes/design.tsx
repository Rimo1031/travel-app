import type { TripItem } from "@travel/shared";
import {
  ArrowUpDown,
  BedDouble,
  CalendarPlus,
  CalendarSync,
  Check,
  Cloud,
  CloudRain,
  EllipsisVertical,
  GripVertical,
  type LucideIcon,
  Navigation,
  Plus,
  RefreshCw,
  Share2,
  Sparkles,
  Sun,
  Trash2,
  Undo2,
} from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Button, buttonClass, IconButton } from "../ui/button.tsx";
import { cn } from "../ui/cn.ts";
import { Badge, EmptyState, Notice, Skeleton } from "../ui/feedback.tsx";
import { Select, TextArea, TextField } from "../ui/field.tsx";
import { DayTabs } from "../ui/tabs.tsx";
import { CategoryIcon, ItemPlaceLine, PlaceLinks } from "../ui/trip-item.tsx";

/* ── 샘플 데이터 (합성) ───────────────────────────────────────────── */

const days = [
  { id: "d1", label: "1일차", sublabel: "3.1 월" },
  { id: "d2", label: "2일차", sublabel: "3.2 화" },
  { id: "d3", label: "3일차", sublabel: "3.3 수" },
  { id: "d4", label: "4일차", sublabel: "3.4 목" },
];

const dayTitles: Record<string, string> = {
  d1: "3월 1일 월요일",
  d2: "3월 2일 화요일",
  d3: "3월 3일 수요일",
  d4: "3월 4일 목요일",
};

/** 샘플 일정 하나 (화면 표시에 쓰는 필드만 채운다) */
function sample(
  id: string,
  fields: Pick<TripItem, "title" | "category"> & Partial<TripItem>,
): TripItem {
  return {
    id,
    tripId: "sample",
    date: "2027-03-02",
    position: 0,
    placeName: null,
    address: null,
    placeLat: null,
    placeLng: null,
    mapUrl: null,
    placeId: null,
    placeDescription: null,
    memo: null,
    visitedAt: null,
    updatedAt: "2027-03-01T00:00:00.000Z",
    ...fields,
  };
}

const stay = { title: "애월 해안 펜션", lat: 33.4637, lng: 126.3105 };

const itemsByDay: Record<string, TripItem[]> = {
  d1: [
    sample("1a", {
      title: "제주공항 도착",
      category: "transport",
      placeName: "제주국제공항",
      placeLat: 33.5104,
      placeLng: 126.4914,
      memo: "1층 렌터카 셔틀 타는 곳",
    }),
    sample("1b", {
      title: "점심",
      category: "meal",
      placeName: "자매국수 본점",
      placeLat: 33.5005,
      placeLng: 126.5163,
    }),
  ],
  d2: [
    sample("2a", {
      title: "한림공원",
      category: "sight",
      placeName: "한림공원",
      placeLat: 33.3893,
      placeLng: 126.2393,
      placeDescription: "야자수길과 용암 동굴을 함께 걸을 수 있는 아열대 식물원",
      memo: "입장권 4인 현장 구매",
    }),
    sample("2b", {
      title: "점심 · 해변 카페",
      category: "meal",
      placeName: "협재해수욕장",
      placeLat: 33.394,
      placeLng: 126.2397,
    }),
    sample("2c", {
      title: "오설록 티뮤지엄",
      category: "sight",
      placeName: "오설록 티뮤지엄",
      placeLat: 33.3059,
      placeLng: 126.2894,
      placeDescription: "녹차밭 사이에 있는 차 박물관. 2층 전망대에서 차밭이 내려다보인다",
    }),
    sample("2d", { title: "저녁 · 흑돼지", category: "meal", placeName: "애월 흑돼지 거리" }),
  ],
  d3: [],
  d4: [
    sample("4a", {
      title: "제주공항 출발",
      category: "transport",
      placeName: "제주국제공항",
      placeLat: 33.5104,
      placeLng: 126.4914,
    }),
  ],
};

/** 하루 앞뒤 숙소 줄 (실제 규칙은 shared의 dayBookends) */
const bookendsByDay: Record<string, { depart: boolean; return: boolean }> = {
  d1: { depart: false, return: true },
  d2: { depart: true, return: true },
  d4: { depart: true, return: false },
};

/* ── 페이지 ──────────────────────────────────────────────────────── */

export function DesignPage() {
  return (
    <div className="mx-auto max-w-6xl px-5 pt-10 pb-24 md:px-8">
      <header className="max-w-2xl">
        <h1 className="text-display font-bold text-ink">디자인 시스템</h1>
        <p className="mt-2 text-body text-ink-2">
          Tripin(트리핀)의 로고, 화면 규칙, 컴포넌트입니다. 아래 일정은 모두 샘플 데이터입니다.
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
        description="흰 바탕과 차가운 회색 위에 보라 하나. 진한 보라는 주요 동작과 선택에, 연보라는 지금 진행 중인 일정과 보조 버튼에 씁니다. AI가 만든 내용(하루 요약 등)은 청록으로 구분합니다."
      >
        <ColorTokens />
      </Section>

      <Section
        title="글자"
        description="Pretendard 한 가지 서체로 모든 위계를 만듭니다. 순서 번호, 날짜, 금액, 기온은 고정폭 숫자(tabular)로 정렬합니다."
      >
        <TypeScale />
      </Section>

      <Section
        title="모서리와 그림자"
        description="그림자는 떠 있는 요소(메뉴, 시트, 끌고 있는 행)에만 씁니다. 목록 행과 입력칸은 평평합니다."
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
        description="진한 배지는 지금 진행 중인 것 하나에만 씁니다. 안내 문구는 화면 안에 놓고, 모달로 띄우지 않습니다."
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

/* ── 조립 예시: 일정 화면 + 홈 '오늘 일정' ─────────────────────────── */

function AssembledExample() {
  return (
    <div className="mt-10 grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
      <TripDayExample />
      <HomeTodayExample />
    </div>
  );
}

function TripDayExample() {
  const [day, setDay] = useState("d2");
  const [moving, setMoving] = useState(false);
  const [added, setAdded] = useState<Record<string, TripItem[]>>({});
  const items = [...(itemsByDay[day] ?? []), ...(added[day] ?? [])];
  const bookends = items.length > 0 ? bookendsByDay[day] : undefined;
  const addItem = () =>
    setAdded((prev) => {
      const list = prev[day] ?? [];
      const item = sample(`${day}-new-${list.length}`, {
        title: "새 일정",
        category: null,
        memo: "눌러서 장소를 골라 주세요",
      });
      return { ...prev, [day]: [...list, item] };
    });

  return (
    <section
      aria-labelledby="ex-trip-title"
      className="min-w-0 rounded-xl border border-line p-5 md:p-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="ex-trip-title" className="text-headline font-bold text-ink">
            제주 가족여행
          </h2>
          <p className="tabular mt-0.5 text-label text-ink-3">3월 1일 – 3월 4일 · 제주</p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button variant="ghost" icon={BedDouble} aria-label="숙소 1곳">
            숙소 <span className="tabular text-ink-3">1</span>
          </Button>
          <IconButton label="여행 관리" icon={EllipsisVertical} />
        </div>
      </div>

      <div className="mt-5">
        <DayTabs
          tabs={days}
          value={day}
          onChange={(id) => {
            setDay(id);
            setMoving(false);
          }}
          idPrefix="ex"
          label="여행 날짜"
        />
      </div>

      <div
        id={`ex-panel-${day}`}
        role="tabpanel"
        aria-labelledby={`ex-tab-${day}`}
        className="mt-6"
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <h3 className="text-subtitle font-semibold whitespace-nowrap text-ink">
            {dayTitles[day]}
            {items.length > 0 && (
              <span className="tabular ml-1.5 text-label font-normal text-ink-3">
                · {items.length}개
              </span>
            )}
          </h3>
          <div className="ml-auto flex items-center gap-1">
            {moving ? (
              <Button icon={Check} onClick={() => setMoving(false)}>
                완료
              </Button>
            ) : (
              <>
                {items.length > 0 && (
                  <Button variant="ghost" icon={ArrowUpDown} onClick={() => setMoving(true)}>
                    일정 옮기기
                  </Button>
                )}
                <Button icon={Plus} onClick={addItem}>
                  일정 추가
                </Button>
              </>
            )}
          </div>
        </div>
        {moving && (
          <p className="mb-2 text-caption text-ink-3" role="status">
            손잡이를 끌어 순서를 바꾸고, 오른쪽 달력 버튼으로 다른 날로 옮겨요.
          </p>
        )}
        {items.length > 0 ? (
          <div key={day} className="animate-enter">
            {bookends?.depart && <SampleBookend kind="depart" hideLinks={moving} />}
            <ol aria-label={`${dayTitles[day]} 일정`} className="flex flex-col">
              {items.map((item, i) => (
                <SampleRow key={item.id} item={item} order={i + 1} moving={moving} />
              ))}
            </ol>
            {bookends?.return && <SampleBookend kind="return" hideLinks={moving} />}
          </div>
        ) : (
          <EmptyState
            icon={<CalendarPlus size={24} aria-hidden />}
            title="이 날은 아직 일정이 없어요"
            description="위의 '일정 추가'로 가고 싶은 곳을 넣어 보세요."
          />
        )}
      </div>
    </section>
  );
}

/** 일정 화면의 한 줄 (trip-page의 SortableRow와 같은 모양, 끌기·편집은 없다) */
function SampleRow({ item, order, moving }: { item: TripItem; order: number; moving: boolean }) {
  return (
    <li className="flex items-center gap-1 border-b border-line last:border-b-0">
      {moving && (
        <span
          aria-hidden
          className="flex h-12 w-8 shrink-0 items-center justify-center rounded-sm text-ink-3"
        >
          <GripVertical size={18} />
        </span>
      )}
      <button
        type="button"
        disabled={moving}
        className={cn(
          "flex min-w-0 flex-1 items-start gap-3 rounded-md py-3 pr-1 text-left transition-colors duration-150",
          moving ? "pl-0" : "pl-1 hover:bg-subtle",
        )}
      >
        <span
          aria-hidden
          className={cn(
            "tabular mt-1.5 w-5 shrink-0 whitespace-nowrap text-right text-caption font-semibold",
            item.placeLat != null ? "text-primary-ink" : "text-ink-3",
          )}
        >
          {order}
        </span>
        <span className="mt-0.5">
          <CategoryIcon category={item.category} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-body font-semibold text-ink">{item.title}</span>
          <ItemPlaceLine item={item} />
          {item.memo && (
            <span className="mt-1 line-clamp-2 block text-label text-ink-2">{item.memo}</span>
          )}
        </span>
      </button>
      {moving ? (
        <IconButton label={`${item.title} 다른 날로 옮기기`} icon={CalendarSync} />
      ) : (
        <PlaceLinks item={item} />
      )}
    </li>
  );
}

/** 하루 앞뒤의 숙소 줄: 번호·편집 없이 지도·길찾기만 */
function SampleBookend({ kind, hideLinks }: { kind: "depart" | "return"; hideLinks: boolean }) {
  const title = kind === "depart" ? "숙소에서 출발" : "숙소로 돌아가기";
  const asItem = sample(`${kind}-sample`, {
    title: `${title}: ${stay.title}`,
    category: "stay",
    placeName: stay.title,
    placeLat: stay.lat,
    placeLng: stay.lng,
  });
  return (
    <div
      className={cn(
        "flex items-center gap-1 border-line",
        kind === "depart" ? "border-b" : "border-t",
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3 py-3 pr-1 pl-1">
        <span aria-hidden className="w-5 shrink-0" />
        <span className="mt-0.5">
          <CategoryIcon category="stay" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-body font-semibold text-ink-2">{title}</span>
          <span className="mt-0.5 block truncate text-label text-ink-3">{stay.title}</span>
        </span>
      </div>
      {!hideLinks && <PlaceLinks item={asItem} />}
    </div>
  );
}

const sampleHours: Array<{
  h: number;
  Icon: LucideIcon;
  label: string;
  temp: number;
  pop: number;
}> = [
  { h: 11, Icon: Sun, label: "맑음", temp: 17, pop: 0 },
  { h: 12, Icon: Sun, label: "맑음", temp: 18, pop: 10 },
  { h: 13, Icon: Cloud, label: "흐림", temp: 18, pop: 30 },
  { h: 14, Icon: CloudRain, label: "비", temp: 16, pop: 60 },
  { h: 15, Icon: CloudRain, label: "비", temp: 15, pop: 70 },
  { h: 16, Icon: Cloud, label: "흐림", temp: 15, pop: 40 },
];

/** 홈의 여행 중 카드 '오늘 일정' (home.tsx의 InTripCard 모양) */
function HomeTodayExample() {
  const [now, next] = [itemsByDay.d2?.[0], itemsByDay.d2?.[1]];
  if (!now || !next) return null;
  return (
    <section aria-labelledby="ex-home-title" className="rounded-xl border border-line p-5">
      <header>
        <h2 id="ex-home-title" className="text-title font-bold text-ink">
          제주 가족여행
        </h2>
        <p className="tabular mt-0.5 text-label text-ink-3">2일차 / 4일 · 3월 2일 화요일</p>
      </header>
      <div className="mt-5 border-t border-line pt-4">
        <h3 className="text-subtitle font-semibold text-ink">오늘 일정</h3>

        <section aria-label="오늘 여행지 날씨" className="mt-4">
          <h4 className="text-label font-semibold text-ink-2">오늘 여행지 날씨</h4>
          <ol className="relative -mx-1 mt-2 flex snap-x gap-1 overflow-x-auto px-1 pb-1">
            {sampleHours.map(({ h, Icon, label, temp, pop }) => (
              <li
                key={h}
                className="flex min-w-14 flex-1 snap-start flex-col items-center gap-1 rounded-md bg-subtle px-1.5 py-2"
              >
                <span className="tabular text-caption text-ink-3">{h}시</span>
                <Icon size={20} aria-hidden className="text-ink-2" />
                <span className="sr-only">{label}</span>
                <span className="tabular text-label font-semibold text-ink">{temp}°</span>
                <span
                  className={cn(
                    "tabular text-caption",
                    pop >= 50 ? "font-semibold text-primary-ink" : "text-ink-3",
                  )}
                >
                  <span className="sr-only">강수 확률 </span>
                  {pop}%
                </span>
              </li>
            ))}
          </ol>
        </section>

        <div className="mt-3 flex flex-col gap-3">
          <div aria-current="step" className="rounded-lg bg-primary-soft px-4 py-3">
            <Badge tone="strong">진행 중</Badge>
            <div className="mt-1.5 flex items-start gap-3">
              <CategoryIcon category={now.category} />
              <div className="min-w-0 flex-1">
                <p className="text-body font-semibold text-ink">{now.title}</p>
                <ItemPlaceLine item={now} />
              </div>
              <PlaceLinks item={now} />
            </div>
          </div>
          <div className="rounded-lg border border-line px-4 py-3">
            <p className="text-caption font-semibold text-ink-3">다음 일정</p>
            <div className="mt-1.5 flex items-start gap-3">
              <CategoryIcon category={next.category} />
              <div className="min-w-0 flex-1">
                <p className="text-body font-semibold text-ink">{next.title}</p>
                <ItemPlaceLine item={next} />
              </div>
            </div>
            <button type="button" className={cn(buttonClass({ size: "md", block: true }), "mt-3")}>
              <Navigation size={18} aria-hidden />
              길찾기
            </button>
          </div>
        </div>

        <div className="mt-3 rounded-md bg-ai-soft px-4 py-3">
          <p className="flex items-center gap-1.5 text-caption font-semibold text-ai">
            <Sparkles size={14} aria-hidden />
            AI 요약
          </p>
          <p className="mt-1 text-body text-pretty text-ink">
            오전엔 한림공원 동굴과 야자수길을 걷고, 점심 뒤 오설록 차밭에서 쉬어 가는 느긋한
            하루예요.
          </p>
        </div>
      </div>
    </section>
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
      { name: "subtle", value: "#f3f5f7", use: "보조 면, 분류 타일" },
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
      { name: "ai", value: "#0b7a75", use: "AI가 만든 내용", dark: true },
      { name: "ai-soft", value: "#e3f5f3", use: "AI 요약 상자 바탕" },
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
    sample: "오늘 일정",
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
    sample: "일정 4개 · 3월 2일 화요일",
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
        <dd className="hidden text-caption text-ink-3 sm:block">순서·날짜·금액·기온</dd>
        <dd className="tabular text-body text-ink">1 2 3 4 · 3.2 화 · 12,400원 · 18°</dd>
      </div>
    </dl>
  );
}

function Shape() {
  const radii = [
    { name: "sm", px: "8px", cls: "rounded-sm", use: "배지, 작은 버튼" },
    { name: "md", px: "12px", cls: "rounded-md", use: "버튼, 입력, 목록 행" },
    { name: "lg", px: "16px", cls: "rounded-lg", use: "메뉴, 진행 중·다음 상자" },
    { name: "xl", px: "20px", cls: "rounded-xl", use: "홈 카드, 지도, 시트" },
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
          <p className="text-caption text-ink-3">segmented 고른 칸, 지도 핀</p>
        </li>
        <li>
          <div className="h-16 rounded-lg bg-bg shadow-overlay" aria-hidden />
          <p className="mt-3 text-label font-semibold text-ink">overlay</p>
          <p className="text-caption text-ink-3">메뉴, 시트, 끌고 있는 행</p>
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
      <TextField
        label="별칭"
        optional
        placeholder="예: 첫날 숙소"
        hint="정하면 목록과 일정 제목에 숙소 이름 대신 보여요."
      />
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
        <Row label="진행 · 예정">
          <Badge tone="strong">진행 중</Badge>
          <Badge tone="strong">2일차</Badge>
          <Badge tone="primary">D-12</Badge>
          <Badge tone="primary">나</Badge>
        </Row>
        <Row label="일정 채우기">
          <Badge tone="success">모든 날 일정 있음</Badge>
          <Badge tone="warning">일정 없는 날 1</Badge>
        </Row>
        <Row label="AI">
          <Badge tone="ai">AI 요약</Badge>
        </Row>
      </div>
      <div className="flex flex-col gap-3">
        <Notice
          tone="success"
          title="'협재 해변'을(를) 3일차로 옮겼어요"
          action={
            <Button size="sm" variant="ghost" icon={Undo2}>
              되돌리기
            </Button>
          }
        />
        <Notice tone="warning" title="3일차에 일정이 없어요">
          일정 화면에서 가고 싶은 곳을 넣어 보세요.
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
          <div key={i} className="flex items-start gap-3 border-b border-line py-3 last:border-b-0">
            <Skeleton className="mt-1 h-4 w-5" />
            <Skeleton className="size-8 rounded-md" />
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
