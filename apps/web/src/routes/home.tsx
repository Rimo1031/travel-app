import { useQuery } from "@tanstack/react-query";
import {
  type HomeDay,
  type HomeView,
  homeViewSchema,
  type ItemCategory,
  type LocalClock as LocalClockData,
  type TripItem,
  type TripWeather,
  tripWeatherSchema,
  type WeatherKind,
} from "@travel/shared";
import {
  BedDouble,
  CalendarDays,
  CalendarPlus,
  ChevronRight,
  Clock,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Landmark,
  type LucideIcon,
  MapPin,
  Navigation,
  Plus,
  Sun,
  TramFront,
  Utensils,
} from "lucide-react";
import { Link, Navigate, useNavigate } from "react-router";
import { ApiError, apiGet } from "../api.ts";
import { Button } from "../ui/button.tsx";
import { Badge, EmptyState, Notice, Skeleton } from "../ui/feedback.tsx";

/*
 * 메인 화면. 서버(/api/home)가 여행지 현지 시각으로 상황과 시간대를 정해 준다.
 * - 여행 중: 00–08시 오늘 미리보기, 08–20시 오늘 일정, 20–24시 내일 미리보기(마지막 날은 오늘 일정)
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
      {home.data?.state === "in_trip" && <InTripCard view={home.data} />}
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

/* ── 여행 중 ─────────────────────────────────────────────────────── */

const focusTitle = {
  today_preview: "오늘 미리보기",
  today: "오늘 일정",
  tomorrow_preview: "내일 미리보기",
} as const;

function InTripCard({ view }: { view: Extract<HomeView, { state: "in_trip" }> }) {
  const { trip, day, focus, stay, clock, dayCount } = view;
  const todayIndex = focus === "tomorrow_preview" ? day.dayIndex - 1 : day.dayIndex;
  const todayDate = focus === "tomorrow_preview" ? shiftDate(day.date, -1) : day.date;
  const weather = useTripWeather(trip.id);
  const todayForecast = weather?.available
    ? weather.daily.find((d) => d.date === todayDate)
    : undefined;
  const dayForecast = weather?.available
    ? weather.daily.find((d) => d.date === day.date)
    : undefined;

  return (
    <section aria-labelledby="home-trip" className="rounded-xl border border-line p-5">
      <header>
        <h1 id="home-trip" className="text-title font-bold text-ink">
          {trip.name}
        </h1>
        <p className="tabular mt-0.5 text-label text-ink-3">
          {todayIndex}일차 / {dayCount}일 · {formatDate(todayDate)}
        </p>
        {(clock.diffMinutes !== 0 || weather?.available) && (
          <div className="mt-2 flex flex-col gap-1">
            {weather?.available && focus !== "tomorrow_preview" && (
              <WeatherLine
                kind={weather.current.kind}
                main={`${Math.round(weather.current.tempC)}°`}
                detail={[
                  weather.current.description,
                  todayForecast &&
                    `최고 ${Math.round(todayForecast.highC)}° 최저 ${Math.round(todayForecast.lowC)}°`,
                  todayForecast && rainText(todayForecast.pop),
                ]}
              />
            )}
            <LocalClock clock={clock} />
          </div>
        )}
      </header>

      <div className="mt-5 border-t border-line pt-4">
        <h2 className="text-subtitle font-semibold text-ink">
          {focusTitle[focus]}
          {focus === "tomorrow_preview" && (
            <span className="tabular ml-1.5 text-label font-normal text-ink-3">
              · {day.dayIndex}일차
            </span>
          )}
        </h2>
        {focus === "tomorrow_preview" && dayForecast && (
          <div className="mt-2">
            <WeatherLine
              kind={dayForecast.kind}
              main={`${Math.round(dayForecast.highC)}° / ${Math.round(dayForecast.lowC)}°`}
              detail={[dayForecast.description, rainText(dayForecast.pop)]}
            />
          </div>
        )}
        {focus === "today" ? <DayList day={day} /> : <DayPreview day={day} />}
        {focus === "today_preview" && stay && <StayLine stay={stay} />}
      </div>

      <Link
        to={`/trips/${trip.id}`}
        className="-mx-2 mt-3 flex items-center justify-between rounded-md px-2 py-2.5 text-label font-semibold text-ink-2 transition-colors duration-150 hover:bg-subtle hover:text-ink"
      >
        <span className="flex items-center gap-2">
          <CalendarDays size={18} aria-hidden className="text-ink-3" />
          전체 일정 보기
        </span>
        <ChevronRight size={18} aria-hidden className="text-ink-3" />
      </Link>
    </section>
  );
}

/** 낮: 오늘 일정 전체. 순서·분류 아이콘·장소, 장소가 있으면 지도로 바로. */
function DayList({ day }: { day: HomeDay }) {
  if (day.items.length === 0) return <EmptyDay />;
  return (
    <ol className="mt-2 flex flex-col">
      {day.items.map((item) => {
        const map = mapHref(item);
        return (
          <li
            key={item.id}
            className="flex items-start gap-3 border-b border-line py-3 last:border-b-0"
          >
            <CategoryIcon category={item.category} />
            <div className="min-w-0 flex-1">
              <p className="text-body font-semibold text-ink">{item.title}</p>
              {placeText(item) && (
                <p className="mt-0.5 text-label text-pretty text-ink-3">{placeText(item)}</p>
              )}
            </div>
            {map && (
              <a
                href={map}
                target="_blank"
                rel="noreferrer"
                className="flex shrink-0 items-center gap-1 rounded-sm px-2 py-1.5 text-label font-semibold text-primary-ink transition-colors duration-150 hover:bg-primary-soft"
              >
                <Navigation size={14} aria-hidden />
                지도
                <span className="sr-only">에서 {item.title} 보기 (새 창)</span>
              </a>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** 아침·저녁: 짧은 요약. 일정 수와 순서대로 이어 쓴 제목. */
function DayPreview({ day }: { day: HomeDay }) {
  if (day.items.length === 0) return <EmptyDay />;
  return (
    <div className="mt-2">
      <p className="tabular text-label text-ink-3">일정 {day.items.length}개</p>
      <ol className="mt-1.5 flex flex-col gap-1">
        {day.items.map((item, i) => (
          <li key={item.id} className="flex items-baseline gap-2.5 text-body text-ink">
            <span className="tabular w-4 shrink-0 text-right text-label text-ink-3">{i + 1}</span>
            <span className="font-semibold">{item.title}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function StayLine({ stay }: { stay: TripItem }) {
  const map = mapHref(stay);
  return (
    <div className="mt-4 flex items-center gap-3 rounded-lg bg-subtle px-4 py-3">
      <BedDouble size={20} aria-hidden className="shrink-0 text-ink-3" />
      <div className="min-w-0 flex-1">
        <p className="text-caption text-ink-3">오늘 묵는 곳</p>
        <p className="text-label font-semibold text-ink">{stay.placeName ?? stay.title}</p>
      </div>
      {map && (
        <a
          href={map}
          target="_blank"
          rel="noreferrer"
          className="shrink-0 rounded-sm px-2 py-1.5 text-label font-semibold text-primary-ink transition-colors duration-150 hover:bg-primary-soft"
        >
          지도<span className="sr-only">에서 숙소 보기 (새 창)</span>
        </a>
      )}
    </div>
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
  const { trip, dDay, nights, emptyDays, clock, firstDayPreview } = view;
  const weather = useTripWeather(trip.id);
  return (
    <section aria-labelledby="home-trip" className="rounded-xl border border-line p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 id="home-trip" className="text-title font-bold text-ink">
            {trip.name}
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

      {weather && (weather.available || weather.reason === "unavailable") && (
        <TripForecast weather={weather} destination={trip.destinationName} />
      )}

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
          {emptyDays > 0 ? (
            <Badge tone="warning">일정 없는 날 {emptyDays}일</Badge>
          ) : (
            <Badge tone="success">모든 날 일정 있음</Badge>
          )}
        </span>
        <ChevronRight size={18} aria-hidden className="shrink-0 text-ink-3" />
      </Link>
    </section>
  );
}

/* ── 날씨 ────────────────────────────────────────────────────────── */

/** 우리 서버를 거쳐 여행지 날씨를 받는다. 실패해도 메인은 그대로 그린다. */
function useTripWeather(tripId: string): TripWeather | undefined {
  const q = useQuery({
    queryKey: ["trip-weather", tripId],
    queryFn: () => apiGet(`/api/trips/${tripId}/weather`, tripWeatherSchema),
    staleTime: 10 * 60_000,
    retry: 1,
  });
  return q.data;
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

function WeatherLine({
  kind,
  main,
  detail,
}: {
  kind: WeatherKind;
  main: string;
  detail: Array<string | false | null | undefined>;
}) {
  const Icon = weatherIcon[kind];
  const rest = detail.filter(Boolean).join(" · ");
  return (
    <p className="flex flex-wrap items-center gap-x-1.5 text-label text-ink-2">
      <Icon size={16} aria-hidden className="shrink-0 text-ink-3" />
      <span className="tabular font-semibold text-ink">{main}</span>
      {rest && <span className="text-ink-3">· {rest}</span>}
    </p>
  );
}

/** 여행 전: 여행 기간 중 예보가 있는 날만 한 줄로. 아직 없으면 언제부터 보이는지 안내. */
function TripForecast({ weather, destination }: { weather: TripWeather; destination: string }) {
  return (
    <div className="mt-5 border-t border-line pt-4">
      <h2 className="text-label font-semibold text-ink-2">{destination} 날씨</h2>
      {!weather.available ? (
        <p className="mt-1 text-label text-ink-3">날씨를 잠시 불러오지 못했어요.</p>
      ) : weather.daily.length === 0 ? (
        <p className="mt-1 text-label text-ink-3">출발 5일 전부터 여행 기간 날씨를 보여 드려요.</p>
      ) : (
        <ul className="mt-3 flex divide-x divide-line overflow-x-auto">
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

/** 강수 확률이 30% 이상일 때만 */
function rainText(pop: number): string | null {
  return pop >= 0.3 ? `비 올 확률 ${Math.round(pop * 100)}%` : null;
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

const categoryIcon: Record<ItemCategory, { Icon: LucideIcon; label: string }> = {
  meal: { Icon: Utensils, label: "식사" },
  sight: { Icon: Landmark, label: "관광" },
  transport: { Icon: TramFront, label: "이동" },
  stay: { Icon: BedDouble, label: "숙소" },
};

function CategoryIcon({ category }: { category: ItemCategory | null }) {
  const c = category ? categoryIcon[category] : { Icon: MapPin, label: "기타" };
  return (
    <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-subtle text-ink-2">
      <c.Icon size={16} aria-hidden />
      <span className="sr-only">{c.label}</span>
    </span>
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

function placeText(item: TripItem): string | null {
  return [item.placeName, item.address].filter(Boolean).join(" · ") || null;
}

/** 지도 링크: 저장된 링크 → 좌표 → 장소 이름·주소 검색 순. 아무것도 없으면 null. */
function mapHref(item: TripItem): string | null {
  if (item.mapUrl) return item.mapUrl;
  const query =
    item.placeLat != null && item.placeLng != null
      ? `${item.placeLat},${item.placeLng}`
      : (item.address ?? item.placeName);
  return query
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
    : null;
}

/** "2027-03-02" → "3월 2일 화요일" (withWeekday=false면 "3월 2일") */
function formatDate(date: string, withWeekday = true): string {
  return new Intl.DateTimeFormat("ko-KR", {
    month: "long",
    day: "numeric",
    ...(withWeekday ? { weekday: "long" } : {}),
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

/** "2027-03-02" → "3.2 화" */
function formatShortDate(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  const weekday = new Intl.DateTimeFormat("ko-KR", { weekday: "short", timeZone: "UTC" }).format(d);
  return `${d.getUTCMonth() + 1}.${d.getUTCDate()} ${weekday}`;
}

function shiftDate(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** -480 → "한국보다 8시간 느림", 30 → "한국보다 30분 빠름" */
function diffText(minutes: number): string {
  const abs = Math.abs(minutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  const amount = [h ? `${h}시간` : "", m ? `${m}분` : ""].filter(Boolean).join(" ");
  return `한국보다 ${amount} ${minutes < 0 ? "느림" : "빠름"}`;
}
