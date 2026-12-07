import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  formatMoney,
  type HomeDay,
  type HomeView,
  homeViewSchema,
  type LocalClock as LocalClockData,
  NEAR_METERS,
  type NowNext as NowNextResult,
  pickHomeMode,
  pickNowNext,
  type TripItem,
  type TripWeather,
  tripHourlyWeatherSchema,
  tripItemSchema,
  tripWeatherSchema,
  type WeatherKind,
} from "@travel/shared";
import {
  CalendarDays,
  CalendarPlus,
  ChevronDown,
  ChevronRight,
  Clock,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  LoaderCircle,
  LocateFixed,
  type LucideIcon,
  Luggage,
  Navigation,
  Plus,
  Sun,
  WalletCards,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router";
import { ApiError, apiGet, apiSend } from "../api.ts";
import { Button, buttonClass } from "../ui/button.tsx";
import { cn } from "../ui/cn.ts";
import { DaySummaryCard, hasSummaryItems } from "../ui/day-summary.tsx";
import { Badge, EmptyState, Notice, Skeleton } from "../ui/feedback.tsx";
import { type HereState, useHere } from "../ui/geolocation.ts";
import {
  CategoryIcon,
  directionsHref,
  formatDate,
  formatShortDate,
  ItemPlaceLine,
  PlaceLinks,
} from "../ui/trip-item.tsx";

/*
 * 메인 화면. 서버(/api/home)가 여행지 현지 시각으로 상황과 시간대를 정해 준다.
 * - 여행 중: 첫 일정 방문 전까지 오늘 미리보기(오늘 날씨·AI 요약), 그 뒤로는 진행 중·다음 일정(현재 위치),
 *   오늘 일정을 다 돌면(위치가 없으면 20시부터) 오늘 마무리: 숙소로 길찾기 버튼 + 내일 미리보기
 * - 여행 전: D-day, 일정 없는 날, 출발 전날 20시 이후에는 첫날 미리보기
 * - 여행 없음: 첫 여행 만들기
 */

export function HomePage() {
  const navigate = useNavigate();
  const home = useQuery({
    queryKey: ["home"],
    queryFn: () => apiGet("/api/home", homeViewSchema),
    retry: (count, err) => !(err instanceof ApiError && err.status === 401) && count < 2,
    refetchInterval: 5 * 60_000,
  });
  const newTrip = () => navigate("/trips/new");

  if (home.error instanceof ApiError && home.error.status === 401)
    return <Navigate to="/login" replace />;

  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 px-5 pt-6 pb-10 md:px-8 md:pt-10">
      {home.isPending && <HomeSkeleton />}
      {home.isError && (
        <Notice
          tone="danger"
          title="메인 정보를 불러오지 못했어요"
          action={
            <Button size="sm" variant="ghost" onClick={() => home.refetch()}>
              다시 시도
            </Button>
          }
        >
          인터넷 연결을 확인한 뒤 다시 시도해 주세요.
        </Notice>
      )}
      {home.data?.state === "in_trip" && (
        // 날짜가 바뀌면 자동 방문 체크 기록(이번 화면에서 부른 일정)을 새로 시작한다
        <InTripCard key={home.data.today.date} view={home.data} />
      )}
      {home.data?.state === "upcoming" && <UpcomingCard view={home.data} />}
      {home.data?.state === "none" && (
        <EmptyState
          icon={<CalendarPlus size={24} aria-hidden />}
          title="첫 여행을 만들어 보세요"
          description="여행 이름과 날짜만 정하면 날짜별 일정표가 생기고, 가족과 함께 채울 수 있어요."
          action={
            <Button size="lg" icon={Plus} onClick={newTrip}>
              새 여행 만들기
            </Button>
          }
        />
      )}

      {home.data && home.data.state !== "none" && (
        <div className="flex flex-col">
          <button
            type="button"
            onClick={newTrip}
            className="-mx-2 flex items-center gap-2 rounded-md px-2 py-3 text-label font-semibold text-ink-2 transition-colors duration-150 hover:bg-subtle hover:text-ink"
          >
            <Plus size={18} aria-hidden className="text-ink-3" />새 여행 만들기
          </button>
          <p className="text-caption text-ink-3">
            지난 여행과 다른 예정 여행은 '일정' 탭에서 볼 수 있어요.
          </p>
        </div>
      )}
    </main>
  );
}

/** 여행 제목: 누르면 그 여행의 일정 화면으로 */
function TripTitleLink({ tripId, name }: { tripId: string; name: string }) {
  return (
    <Link
      to={`/trips/${tripId}`}
      className="group inline-flex items-center gap-1 rounded-sm hover:text-primary-ink"
    >
      {name}
      <ChevronRight
        size={20}
        aria-hidden
        className="shrink-0 text-ink-3 transition-colors duration-150 group-hover:text-primary-ink"
      />
    </Link>
  );
}

/* ── 여행 중 ─────────────────────────────────────────────────────── */

/**
 * 여행 중 화면의 아래쪽 내용 (고르는 규칙은 shared의 pickHomeMode).
 * - preview: 첫 일정 방문 전까지 — 오늘 날씨(1시간 단위) + AI 요약 + 첫 일정 길찾기 + 접어 둔 오늘 일정
 * - today: 오늘 날씨(1시간 단위) + 현재 위치로 진행 중·다음 일정 (위치가 없으면 오늘 일정 전체)
 * - wrapup: 오늘 마무리 — 숙소로 길찾기 버튼 + 오늘 쓴 돈 + 내일 미리보기(오늘 미리보기와 같은 화면, 첫 일정 길찾기 없이)
 */

function InTripCard({ view }: { view: Extract<HomeView, { state: "in_trip" }> }) {
  const { trip, today, tomorrow, focus, stay, clock, dayCount, spentToday, packingReturn } = view;
  const todayIndex = today.dayIndex;

  const here = useHere();
  const picked =
    here.state.status === "on" && today.items.length > 0
      ? pickNowNext(today.items, here.state.here, stay)
      : null;
  // 근처에 왔는데 아직 체크 안 된 일정은 방문함으로 자동 체크 (서버 API가 멱등이라 가족이 겹쳐도 괜찮다)
  useAutoVisit(trip.id, picked?.toVisit?.id ?? null);

  const mode = pickHomeMode({ focus, todayItems: today.items, picked });

  return (
    <section aria-labelledby="home-trip" className="rounded-xl border border-line p-5">
      <header>
        <h1 id="home-trip" className="text-title font-bold text-ink">
          <TripTitleLink tripId={trip.id} name={trip.name} />
        </h1>
        <p className="tabular mt-0.5 text-label text-ink-3">
          {todayIndex}일차 / {dayCount}일 · {formatDate(today.date)}
        </p>
        {/* 날씨는 아래 각 화면의 시간별 날씨로 (헤더에는 현지 시각만) */}
        {clock.diffMinutes !== 0 && (
          <div className="mt-2">
            <LocalClock clock={clock} />
          </div>
        )}
      </header>

      <div className="mt-5 border-t border-line pt-4">
        {mode === "preview" && <DayPreviewSection tripId={trip.id} day={today} dayWord="오늘" />}
        {mode === "today" && (
          <>
            <h2 className="text-subtitle font-semibold text-ink">오늘 일정</h2>
            <HourlyWeatherStrip
              tripId={trip.id}
              date={today.date}
              step={1}
              label="오늘 여행지 날씨"
            />
            <NowNext day={today} here={here.state} onStart={here.start} picked={picked} />
          </>
        )}
        {mode === "wrapup" && (
          <>
            <h2 className="text-subtitle font-semibold text-ink">오늘 마무리</h2>
            {stay && <GoToStayButton stay={stay} />}
            <SpentTodayLink
              tripId={trip.id}
              dayIndex={todayIndex}
              spent={spentToday}
              look="button"
              className="mt-2"
            />
            {tomorrow ? (
              // 오늘 미리보기와 같은 화면에 내일 데이터 (첫 일정 길찾기는 빼고)
              <div className="mt-3 border-t border-line pt-4">
                <DayPreviewSection
                  tripId={trip.id}
                  day={tomorrow}
                  dayWord="내일"
                  as="h3"
                  showFirst={false}
                />
              </div>
            ) : (
              <p className="mt-3 text-label text-ink-3">
                여행 마지막 날이에요. 오늘 일정을 모두 마쳤어요.
              </p>
            )}
          </>
        )}
      </div>

      {/* 오늘 마무리에서는 위로 올라간다. 전체 일정은 여행 제목을 눌러 본다 */}
      {mode !== "wrapup" && (
        <SpentTodayLink
          tripId={trip.id}
          dayIndex={todayIndex}
          spent={spentToday}
          className="mt-3"
        />
      )}
      {/* 마지막 날: 돌아갈 짐 → 준비물 '돌아올 때' */}
      {packingReturn && (
        <PackingLink
          to={`/trips/${trip.id}/packing/return`}
          label="돌아갈 짐 챙기기"
          counts={packingReturn}
          className={mode === "wrapup" ? "mt-3" : undefined}
        />
      )}
    </section>
  );
}

/**
 * 낮: 현재 위치로 "진행 중"·"다음 일정"만 보여 준다 (규칙은 shared의 pickNowNext, 위치는 InTripCard가 받는다).
 * 위치를 아직 안 켰거나 못 받으면 오늘 일정 전체 목록. 전체 목록은 언제든 펼쳐 볼 수 있다.
 */
function NowNext({
  day,
  here,
  onStart,
  picked,
}: {
  day: HomeDay;
  here: HereState;
  onStart: () => void;
  picked: NowNextResult | null;
}) {
  if (day.items.length === 0) return <EmptyDay />;

  if (!picked) {
    return (
      <>
        {here.status === "off" && (
          <Button
            variant="secondary"
            size="sm"
            icon={LocateFixed}
            onClick={onStart}
            className="mt-3"
          >
            내 위치로 지금 일정 보기
          </Button>
        )}
        {here.status === "locating" && (
          <p role="status" className="mt-3 flex items-center gap-1.5 text-label text-ink-3">
            <LoaderCircle size={16} aria-hidden className="animate-spin" />
            현재 위치를 확인하는 중이에요
          </p>
        )}
        {here.status === "denied" && (
          <p className="mt-3 text-label text-ink-3">
            위치 권한이 꺼져 있어 오늘 일정 전체를 보여 드려요. 브라우저 설정에서 위치를 허용하면
            지금 일정과 다음 일정을 골라 드려요.
          </p>
        )}
        {here.status === "unavailable" && (
          <p className="mt-3 text-label text-ink-3">
            현재 위치를 알 수 없어 오늘 일정 전체를 보여 드려요.
          </p>
        )}
        <DayList day={day} />
      </>
    );
  }

  const { current, next, leftFrom } = picked;
  return (
    <>
      <div className="mt-3 flex flex-col gap-3">
        {current ? (
          <NowCard kind="now" item={current} />
        ) : (
          leftFrom && (
            <p className="text-label text-ink-3">
              이동 중 · <span className="font-semibold text-ink-2">{leftFrom.title}</span>에서 출발
            </p>
          )
        )}
        {next ? (
          <NowCard kind="next" item={next} />
        ) : (
          <p className="text-label text-ink-3">오늘 남은 일정이 없어요.</p>
        )}
        {here.status === "on" && here.accuracy > NEAR_METERS && (
          <p className="text-caption text-ink-3">
            위치 오차가 커서(약 {Math.round(here.accuracy)}m) 정확하지 않을 수 있어요.
          </p>
        )}
      </div>
      <ShowTodayToggle day={day} highlight={current?.id ?? null} />
    </>
  );
}

/**
 * 일정 하나를 방문함으로 체크한다 (PUT /api/items/:id/visit, 멱등 — 그날 앞순서의 체크 안 된 일정도 함께). 같은 일정은 한 번만 부르고,
 * 실패하면 다음 위치 갱신 때 다시 시도한다. 결과는 홈 화면 데이터에 바로 반영한다.
 */
function useAutoVisit(tripId: string, itemId: string | null) {
  const queryClient = useQueryClient();
  const asked = useRef(new Set<string>());
  const visit = useMutation({
    mutationFn: (id: string) => apiSend("PUT", `/api/items/${id}/visit`, undefined, tripItemSchema),
    onSuccess: (item) => {
      queryClient.setQueryData<HomeView>(["home"], (v) =>
        v?.state === "in_trip"
          ? {
              ...v,
              today: {
                ...v.today,
                items: v.today.items.map((i) => (i.id === item.id ? item : i)),
              },
            }
          : v,
      );
      // 서버가 앞순서의 체크 안 된 일정도 함께 체크한다: 홈·일정 목록을 다시 불러온다
      void queryClient.invalidateQueries({ queryKey: ["home"] });
      void queryClient.invalidateQueries({ queryKey: ["trip-items", tripId] });
    },
    onError: (_err, id) => {
      asked.current.delete(id);
    },
  });
  const { mutate } = visit;
  useEffect(() => {
    if (!itemId || asked.current.has(itemId)) return;
    asked.current.add(itemId);
    mutate(itemId);
  }, [itemId, mutate]);
}

/** '오늘 일정 모두 보기' 펼치기 (자동으로 고른 화면이 틀렸을 때 바로 확인) */
function ShowTodayToggle({ day, highlight }: { day: HomeDay; highlight: string | null }) {
  const [open, setOpen] = useState(false);
  if (day.items.length === 0) return null;
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="-mx-2 mt-2 flex items-center gap-1 rounded-sm px-2 py-1.5 text-label font-semibold text-ink-3 transition-colors duration-150 hover:bg-subtle hover:text-ink-2"
      >
        <ChevronDown
          size={16}
          aria-hidden
          className={cn("transition-transform duration-150", open && "rotate-180")}
        />
        오늘 일정 모두 보기
        <span className="tabular font-normal">({day.items.length})</span>
      </button>
      {open && <DayList day={day} highlight={highlight} />}
    </>
  );
}

/**
 * 오늘 마무리: 숙소로 길찾기 버튼만 (현위치 → 오늘 묵는 숙소, 대중교통).
 * 어느 숙소인지는 가족이 알고 있으니 이름·위치는 따로 보이지 않는다 (화면 읽기 프로그램에는 알려 준다).
 * 길찾기를 만들 수 없는 숙소면 그리지 않는다.
 */
function GoToStayButton({ stay }: { stay: TripItem }) {
  const directions = directionsHref(stay);
  if (!directions) return null;
  return (
    <a
      href={directions}
      target="_blank"
      rel="noreferrer"
      className={cn(buttonClass({ size: "md", block: true }), "mt-3")}
    >
      <Navigation size={18} aria-hidden />
      숙소로 길찾기
      <span className="sr-only">
        : 현위치에서 {stay.placeName ?? stay.title}까지 대중교통 (구글 지도, 새 창)
      </span>
    </a>
  );
}

/**
 * 진행 중·다음 일정 카드. 진행 중은 DESIGN.md의 itinerary-row-now (primary-soft 바탕 + strong 배지),
 * 다음 일정은 길찾기(현위치 → 그 장소)를 크게.
 */
function NowCard({ kind, item }: { kind: "now" | "next" | "first"; item: TripItem }) {
  const directions = kind === "now" ? null : directionsHref(item);
  return (
    <div
      aria-current={kind === "now" ? "step" : undefined}
      className={cn(
        "rounded-lg px-4 py-3",
        kind === "now" ? "bg-primary-soft" : "border border-line",
      )}
    >
      {kind === "now" ? (
        <Badge tone="strong">진행 중</Badge>
      ) : (
        <p className="text-caption font-semibold text-ink-3">
          {kind === "first" ? "첫 일정" : "다음 일정"}
        </p>
      )}
      <div className="mt-1.5 flex items-start gap-3">
        <CategoryIcon category={item.category} />
        <div className="min-w-0 flex-1">
          <p className="text-body font-semibold text-ink">{item.title}</p>
          <ItemPlaceLine item={item} />
        </div>
        {!directions && <PlaceLinks item={item} />}
      </div>
      {directions && (
        <a
          href={directions}
          target="_blank"
          rel="noreferrer"
          className={cn(buttonClass({ size: "md", block: true }), "mt-3")}
        >
          <Navigation size={18} aria-hidden />
          길찾기
          <span className="sr-only">: 현위치에서 {item.title}까지 대중교통 (구글 지도, 새 창)</span>
        </a>
      )}
    </div>
  );
}

/** 오늘 일정 전체. 순서·분류 아이콘·장소, 장소가 있으면 지도·길찾기로 바로. */
function DayList({ day, highlight = null }: { day: HomeDay; highlight?: string | null }) {
  if (day.items.length === 0) return <EmptyDay />;
  return (
    <ol className="mt-2 flex flex-col">
      {day.items.map((item) => {
        return (
          <li
            key={item.id}
            aria-current={item.id === highlight ? "step" : undefined}
            className={cn(
              "flex items-start gap-3 border-b border-line py-3 last:border-b-0",
              item.id === highlight && "-mx-2 rounded-md bg-primary-soft px-2",
            )}
          >
            <CategoryIcon category={item.category} />
            <div className="min-w-0 flex-1">
              <p className="text-body font-semibold text-ink">{item.title}</p>
              <ItemPlaceLine item={item} />
            </div>
            <PlaceLinks item={item} />
          </li>
        );
      })}
    </ol>
  );
}

/** 미리보기: 일정 수와 순서대로 이어 쓴 제목. */
function DayPreview({ day }: { day: HomeDay }) {
  if (day.items.length === 0) return <EmptyDay />;
  return (
    <div className="mt-2">
      <p className="tabular text-label text-ink-3">일정 {day.items.length}개</p>
      <PreviewList day={day} />
    </div>
  );
}

/** 번호와 제목만 있는 짧은 목록 */
function PreviewList({ day }: { day: HomeDay }) {
  return (
    <ol className="mt-1.5 flex flex-col gap-1">
      {day.items.map((item, i) => (
        <li key={item.id} className="flex items-baseline gap-2.5 text-body text-ink">
          <span className="tabular w-5 shrink-0 whitespace-nowrap text-right text-label text-ink-3">
            {i + 1}
          </span>
          <span className="font-semibold">{item.title}</span>
        </li>
      ))}
    </ol>
  );
}

/**
 * 오늘 쓴 돈 (원화 합계·건수) → 그날 경비 화면.
 * look="row": 카드 아래 줄 / "button": 오늘 마무리에서 숙소 길찾기 아래 보조(secondary) 버튼
 */
/**
 * 준비물 화면으로 가는 한 줄. 오른쪽에 남은 개수(warning) / 모두 챙김(success), 목록이 없으면 '목록 만들기'.
 * showCount가 false면 개수 배지는 빼고 바로 가기만
 */
function PackingLink({
  to,
  label,
  counts,
  showCount = true,
  className,
}: {
  to: string;
  label: string;
  counts: { remaining: number; total: number };
  showCount?: boolean;
  className?: string;
}) {
  return (
    <Link
      to={to}
      className={cn(
        "-mx-2 flex items-center justify-between gap-3 rounded-md px-2 py-2.5 transition-colors duration-150 hover:bg-subtle",
        className,
      )}
    >
      <span className="flex min-w-0 items-center gap-2 text-label font-semibold text-ink-2">
        <Luggage size={18} aria-hidden className="shrink-0 text-ink-3" />
        {label}
      </span>
      <span className="flex shrink-0 items-center gap-1 text-label">
        {counts.total === 0 ? (
          <span className="text-ink-3">목록 만들기</span>
        ) : (
          showCount &&
          (counts.remaining > 0 ? (
            <Badge tone="warning">{counts.remaining}개 남음</Badge>
          ) : (
            <Badge tone="success">모두 챙김</Badge>
          ))
        )}
        <ChevronRight size={18} aria-hidden className="text-ink-3" />
      </span>
    </Link>
  );
}

function SpentTodayLink({
  tripId,
  dayIndex,
  spent,
  look = "row",
  className,
}: {
  tripId: string;
  dayIndex: number;
  spent: { krw: number; count: number };
  look?: "row" | "button";
  className?: string;
}) {
  if (look === "button") {
    return (
      <Link
        to={`/trips/${tripId}/expenses/day/${dayIndex}`}
        className={cn(buttonClass({ variant: "secondary", size: "md", block: true }), className)}
      >
        <WalletCards size={18} aria-hidden />
        {spent.count > 0 ? (
          <>
            오늘 쓴 돈
            <span className="tabular font-normal">
              {formatMoney(spent.krw, "KRW")} · {spent.count}건
            </span>
          </>
        ) : (
          "오늘 쓴 돈 기록하기"
        )}
      </Link>
    );
  }
  return (
    <Link
      to={`/trips/${tripId}/expenses/day/${dayIndex}`}
      className={cn(
        "-mx-2 flex items-center justify-between rounded-md px-2 py-2.5 text-label font-semibold text-ink-2 transition-colors duration-150 hover:bg-subtle hover:text-ink",
        className,
      )}
    >
      <span className="flex items-center gap-2">
        <WalletCards size={18} aria-hidden className="text-ink-3" />
        오늘 쓴 돈
      </span>
      <span className="tabular flex items-center gap-1 text-ink">
        {spent.count > 0 ? (
          <>
            {formatMoney(spent.krw, "KRW")}
            <span className="font-normal text-ink-3">· {spent.count}건</span>
          </>
        ) : (
          <span className="font-normal text-ink-3">기록하기</span>
        )}
        <ChevronRight size={18} aria-hidden className="text-ink-3" />
      </span>
    </Link>
  );
}

/**
 * 하루 미리보기: 제목 + 여행지 날씨(1시간 단위) + AI 요약(관광 일정이 있을 때) + 첫 일정 길찾기 + 접어 둔 일정.
 * '오늘 미리보기'(첫 일정 방문 전)와 '오늘 마무리'의 '내일 미리보기'가 같이 쓴다 (문구·데이터만 다르다).
 * 내일 미리보기는 첫 일정 길찾기를 빼고 쓴다 (showFirst=false).
 */
function DayPreviewSection({
  tripId,
  day,
  dayWord,
  as: Heading = "h2",
  showFirst = true,
}: {
  tripId: string;
  day: HomeDay;
  dayWord: "오늘" | "내일";
  as?: "h2" | "h3";
  showFirst?: boolean;
}) {
  return (
    <>
      <Heading className="text-subtitle font-semibold text-ink">{dayWord} 미리보기</Heading>
      <HourlyWeatherStrip
        tripId={tripId}
        date={day.date}
        step={1}
        label={`${dayWord} 여행지 날씨`}
      />
      {/* 요약은 관광 일정으로만 만든다 (서버의 day-summaries) */}
      {hasSummaryItems(day.items) && (
        <DaySummaryCard
          tripId={tripId}
          date={day.date}
          loadingText={`AI가 ${dayWord} 일정을 요약하는 중이에요`}
        />
      )}
      <DayPreviewBody day={day} dayWord={dayWord} showFirst={showFirst} />
    </>
  );
}

/**
 * 미리보기 본문: 첫 일정으로 가는 길찾기 + 접어 둔 전체 일정 목록.
 * 첫 일정은 숙소가 아닌 첫 항목 (숙소는 보통 그날 목록 끝이나 처음에 있어 출발지가 된다).
 */
function DayPreviewBody({
  day,
  dayWord,
  showFirst,
}: {
  day: HomeDay;
  dayWord: "오늘" | "내일";
  showFirst: boolean;
}) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  if (day.items.length === 0) return <EmptyDay />;
  const first = day.items.find((i) => i.category !== "stay") ?? day.items[0];
  return (
    <>
      {showFirst && first && (
        <div className="mt-3">
          <NowCard kind="first" item={first} />
        </div>
      )}
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((v) => !v)}
        className="-mx-2 mt-2 flex items-center gap-1 rounded-sm px-2 py-1.5 text-label font-semibold text-ink-3 transition-colors duration-150 hover:bg-subtle hover:text-ink-2"
      >
        <ChevronDown
          size={16}
          aria-hidden
          className={cn("transition-transform duration-150", open && "rotate-180")}
        />
        {dayWord} 일정 모두 보기
        <span className="tabular font-normal">({day.items.length})</span>
      </button>
      <div id={listId} hidden={!open}>
        <PreviewList day={day} />
      </div>
    </>
  );
}

function EmptyDay() {
  return (
    <p className="mt-2 text-label text-ink-3">
      이 날은 아직 일정이 없어요. 전체 일정에서 채워 보세요.
    </p>
  );
}

/* ── 여행 전 ─────────────────────────────────────────────────────── */

function UpcomingCard({ view }: { view: Extract<HomeView, { state: "upcoming" }> }) {
  const { trip, dDay, nights, emptyDays, clock, firstDayPreview, prepSpent, packing } = view;
  // 일별 예보는 오늘부터 최대 10일이라 그보다 먼 여행은 날씨를 받지도, 그리지도 않는다
  const weather = useTripWeather(trip.id, dDay <= 10);
  const showWeather =
    weather && (weather.available ? weather.daily.length > 0 : weather.reason === "unavailable");
  return (
    <section aria-labelledby="home-trip" className="rounded-xl border border-line p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 id="home-trip" className="text-title font-bold text-ink">
            <TripTitleLink tripId={trip.id} name={trip.name} />
          </h1>
          <p className="tabular mt-0.5 text-label text-ink-3">
            {formatDate(trip.startDate, false)} – {formatDate(trip.endDate, false)} ·{" "}
            {nights > 0 ? `${nights}박 ${nights + 1}일` : "당일"}
          </p>
        </div>
        <p className="tabular shrink-0 text-headline font-bold text-ink">
          <span aria-hidden>D-{dDay}</span>
          <span className="sr-only">출발까지 {dDay}일</span>
        </p>
      </div>
      {clock.diffMinutes !== 0 && (
        <div className="mt-3">
          <LocalClock clock={clock} />
        </div>
      )}

      {showWeather && <TripForecast weather={weather} destination={trip.destinationName} />}

      {firstDayPreview && (
        <div className="mt-5 border-t border-line pt-4">
          <h2 className="text-subtitle font-semibold text-ink">
            내일 미리보기<span className="ml-1.5 text-label font-normal text-ink-3">· 1일차</span>
          </h2>
          <DayPreview day={firstDayPreview} />
        </div>
      )}

      <Link
        to={`/trips/${trip.id}`}
        className="-mx-2 mt-4 flex items-center justify-between gap-3 rounded-md px-2 py-2.5 transition-colors duration-150 hover:bg-subtle"
      >
        <span className="flex min-w-0 items-center gap-2 text-label font-semibold text-ink-2">
          <CalendarDays size={18} aria-hidden className="shrink-0 text-ink-3" />
          일정 채우기
        </span>
        <span className="flex shrink-0 items-center gap-1">
          {emptyDays > 0 ? (
            <Badge tone="warning">일정 없는 날 {emptyDays}일</Badge>
          ) : (
            <Badge tone="success">모든 날 일정 있음</Badge>
          )}
          <ChevronRight size={18} aria-hidden className="text-ink-3" />
        </span>
      </Link>
      {/* 준비물 화면 (출발할 때). 남은 개수는 출발 전날에만 */}
      <PackingLink
        to={`/trips/${trip.id}/packing/out`}
        label="준비물 챙기기"
        counts={packing}
        showCount={dDay === 1}
      />
      {/* 떠나기 전에 쓴 돈(항공권·숙소 예약·보험 등) → 준비 경비 화면 */}
      <Link
        to={`/trips/${trip.id}/expenses/prep`}
        className="-mx-2 flex items-center justify-between gap-3 rounded-md px-2 py-2.5 transition-colors duration-150 hover:bg-subtle"
      >
        <span className="flex min-w-0 items-center gap-2 text-label font-semibold text-ink-2">
          <WalletCards size={18} aria-hidden className="shrink-0 text-ink-3" />
          여행 준비 경비
        </span>
        <span className="tabular flex shrink-0 items-center gap-1 text-label font-semibold text-ink">
          {prepSpent.count > 0 ? (
            <>
              {formatMoney(prepSpent.krw, "KRW")}
              <span className="font-normal text-ink-3">· {prepSpent.count}건</span>
            </>
          ) : (
            <span className="font-normal text-ink-3">기록하기</span>
          )}
          <ChevronRight size={18} aria-hidden className="text-ink-3" />
        </span>
      </Link>
    </section>
  );
}

/* ── 날씨 ────────────────────────────────────────────────────────── */

/** 우리 서버를 거쳐 여행지 날씨를 받는다. 실패해도 메인은 그대로 그린다. */
function useTripWeather(tripId: string, enabled = true): TripWeather | undefined {
  const q = useQuery({
    queryKey: ["trip-weather", tripId],
    queryFn: () => apiGet(`/api/trips/${tripId}/weather`, tripWeatherSchema),
    enabled,
    staleTime: 10 * 60_000,
    retry: 1,
  });
  return q.data;
}

/**
 * 여행지의 하루 날씨를 step(1·3)시간 단위로 한 줄에 (현지 시각). 좁은 화면에서는 옆으로 넘긴다.
 * 예보는 지금 시각부터라 오늘은 남은 시간만 나온다.
 * 날씨를 쓸 수 없거나(좌표·키 없음, 실패) 예보 범위 밖이면 그리지 않는다.
 */
function HourlyWeatherStrip({
  tripId,
  date,
  label,
  step = 3,
}: {
  tripId: string;
  date: string;
  label: string;
  step?: 1 | 3;
}) {
  const q = useQuery({
    queryKey: ["trip-weather-hourly", tripId, date, step],
    queryFn: () =>
      apiGet(
        `/api/trips/${tripId}/weather/hourly?date=${date}&step=${step}`,
        tripHourlyWeatherSchema,
      ),
    staleTime: 10 * 60_000,
    retry: 1,
  });
  if (q.isPending) {
    return (
      <div role="status" aria-label="날씨를 불러오는 중" className="mt-4">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="mt-2 h-20 w-full rounded-md" />
      </div>
    );
  }
  const data = q.data;
  if (!data?.available || data.hours.length === 0) return null;
  return (
    <section aria-label={label} className="mt-4">
      <h3 className="text-label font-semibold text-ink-2">{label}</h3>
      {/* relative: 칸 안의 sr-only(absolute)가 이 스크롤 영역에 잘리게 한다. 없으면 페이지 너비가 늘어나
          모바일에서 화면이 옆으로 밀리고 아래 탭이 화면 밖으로 나간다 */}
      <ol className="relative -mx-1 mt-2 flex snap-x gap-1 overflow-x-auto px-1 pb-1">
        {data.hours.map((h) => {
          const Icon = weatherIcon[h.kind];
          return (
            <li
              key={h.time}
              className="flex min-w-14 flex-1 snap-start flex-col items-center gap-1 rounded-md bg-subtle px-1.5 py-2"
            >
              <span className="tabular text-caption text-ink-3">
                {Number(h.time.slice(0, 2))}시
              </span>
              <Icon size={20} aria-hidden className="text-ink-2" />
              <span className="sr-only">{h.description}</span>
              <span className="tabular text-label font-semibold text-ink">
                {Math.round(h.tempC)}°
              </span>
              <span
                className={cn(
                  "tabular text-caption",
                  h.pop >= 0.5 ? "font-semibold text-primary-ink" : "text-ink-3",
                )}
              >
                <span className="sr-only">강수 확률 </span>
                {Math.round(h.pop * 100)}%
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

const weatherIcon: Record<WeatherKind, LucideIcon> = {
  clear: Sun,
  partly: CloudSun,
  cloudy: Cloud,
  rain: CloudRain,
  snow: CloudSnow,
  thunder: CloudLightning,
  fog: CloudFog,
};

/** 여행 전: 여행 기간 중 예보가 있는 날만 한 줄로. 예보가 하나도 없으면 부르는 쪽에서 그리지 않는다. */
function TripForecast({ weather, destination }: { weather: TripWeather; destination: string }) {
  return (
    <div className="mt-5 border-t border-line pt-4">
      <h2 className="text-label font-semibold text-ink-2">{destination} 날씨</h2>
      {!weather.available ? (
        <p className="mt-1 text-label text-ink-3">날씨를 잠시 불러오지 못했어요.</p>
      ) : (
        <ul className="relative mt-3 flex divide-x divide-line overflow-x-auto">
          {weather.daily.map((d) => {
            const Icon = weatherIcon[d.kind];
            return (
              <li key={d.date} className="flex min-w-18 flex-1 flex-col items-center gap-1 py-1">
                <span className="tabular text-caption text-ink-3">{formatShortDate(d.date)}</span>
                <Icon size={22} aria-hidden className="text-ink-2" />
                <span className="sr-only">{d.description}</span>
                <span className="tabular text-label font-semibold text-ink">
                  {Math.round(d.highC)}°{" "}
                  <span className="font-normal text-ink-3">{Math.round(d.lowC)}°</span>
                </span>
                {d.pop >= 0.3 && (
                  <span className="tabular text-caption text-ink-3">
                    비 {Math.round(d.pop * 100)}%
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/* ── 공용 ────────────────────────────────────────────────────────── */

/** 해외(한국과 시차가 있을 때)만 현지 시각과 시차를 보여 준다. */
function LocalClock({ clock }: { clock: LocalClockData }) {
  if (clock.diffMinutes === 0) return null;
  return (
    <p className="flex items-center gap-1.5 text-label text-ink-2">
      <Clock size={16} aria-hidden className="shrink-0 text-ink-3" />
      <span className="tabular font-semibold text-ink">현지 {clock.time}</span>
      <span className="text-ink-3">· {diffText(clock.diffMinutes)}</span>
    </p>
  );
}

function HomeSkeleton() {
  return (
    <div
      className="rounded-xl border border-line p-5"
      role="status"
      aria-label="메인 정보를 불러오는 중"
    >
      <Skeleton className="h-6 w-1/2" />
      <Skeleton className="mt-2 h-4 w-1/3" />
      <div className="mt-6 space-y-4">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex gap-3">
            <Skeleton className="size-8" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── 형식 ────────────────────────────────────────────────────────── */

/** -480 → "한국보다 8시간 느림", 30 → "한국보다 30분 빠름" */
function diffText(minutes: number): string {
  const abs = Math.abs(minutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  const amount = [h ? `${h}시간` : "", m ? `${m}분` : ""].filter(Boolean).join(" ");
  return `한국보다 ${amount} ${minutes < 0 ? "느림" : "빠름"}`;
}
