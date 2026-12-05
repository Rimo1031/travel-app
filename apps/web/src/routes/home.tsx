import {
  CalendarDays,
  CalendarPlus,
  ChevronRight,
  Cloud,
  CloudRain,
  CloudSun,
  type LucideIcon,
  MapPin,
  Plus,
  Sun,
} from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Button } from "../ui/button.tsx";
import { cn } from "../ui/cn.ts";
import { Badge, EmptyState } from "../ui/feedback.tsx";

/* ── 화면 모델 ───────────────────────────────────────────────────────
 * 서버 API가 생기면 이 모양으로 받아 온다. 지금은 아래 샘플을 쓴다.
 */

type WeatherKind = "clear" | "partly" | "cloudy" | "rain";
type Weather = { kind: WeatherKind; tempC: number; label: string };
type DayForecast = { date: string; weekday: string; kind: WeatherKind; high: number; low: number };

type HomeItem = { time?: string; title: string; place?: string };

type HomeView =
  | {
      state: "in_trip";
      trip: { id: string; name: string; dayIndex: number; dateLabel: string; location: string };
      weather?: Weather;
      now?: HomeItem;
      next?: HomeItem & { startsIn: string };
      remainingToday: number;
    }
  | {
      state: "upcoming";
      trip: { id: string; name: string; dateRange: string; nights: string; location: string };
      dDay: number;
      emptyDays: number;
      /** 출발 10일 이내면 여행 기간 예보, 아니면 없음 */
      forecast?: DayForecast[];
    }
  | { state: "none" };

const samples: Record<HomeView["state"], HomeView> = {
  in_trip: {
    state: "in_trip",
    trip: {
      id: "example",
      name: "제주 가족여행",
      dayIndex: 2,
      dateLabel: "3월 2일 화요일",
      location: "제주",
    },
    weather: { kind: "partly", tempC: 14, label: "구름 조금" },
    now: { time: "10:00", title: "한림공원", place: "제주시 한림읍 한림로 300" },
    next: {
      time: "13:00",
      title: "점심 · 협재 해변 카페",
      place: "협재해수욕장",
      startsIn: "2시간 30분 후",
    },
    remainingToday: 3,
  },
  upcoming: {
    state: "upcoming",
    trip: {
      id: "example",
      name: "제주 가족여행",
      dateRange: "3월 1일 – 3월 4일",
      nights: "3박 4일",
      location: "제주",
    },
    dDay: 7,
    emptyDays: 1,
    forecast: [
      { date: "3.1", weekday: "월", kind: "clear", high: 13, low: 6 },
      { date: "3.2", weekday: "화", kind: "partly", high: 14, low: 7 },
      { date: "3.3", weekday: "수", kind: "rain", high: 11, low: 8 },
      { date: "3.4", weekday: "목", kind: "cloudy", high: 12, low: 6 },
    ],
  },
  none: { state: "none" },
};

const sampleKeys: Record<string, HomeView["state"]> = {
  now: "in_trip",
  before: "upcoming",
  none: "none",
};

/* ── 페이지 ──────────────────────────────────────────────────────── */

export function HomePage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const view = samples[sampleKeys[params.get("state") ?? "now"] ?? "in_trip"];
  const newTrip = () => navigate("/trips/new");

  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 px-5 pt-6 pb-10 md:px-8 md:pt-10">
      <Badge tone="neutral" className="self-end">
        샘플 데이터
      </Badge>

      {view.state === "in_trip" && <InTripCard view={view} />}
      {view.state === "upcoming" && <UpcomingCard view={view} />}
      {view.state === "none" && (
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

      {view.state !== "none" && (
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

function InTripCard({ view }: { view: Extract<HomeView, { state: "in_trip" }> }) {
  const { trip, weather, now, next, remainingToday } = view;
  return (
    <section aria-labelledby="home-trip" className="rounded-xl border border-line p-5">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 id="home-trip" className="text-title font-bold text-ink">
            {trip.name}
          </h1>
          <p className="tabular mt-0.5 text-label text-ink-3">
            {trip.dayIndex}일차 · {trip.dateLabel}
          </p>
        </div>
        {weather && <WeatherChip weather={weather} location={trip.location} />}
      </header>

      <div className="mt-5 flex flex-col gap-1">
        {now ? (
          <ItemBlock label="지금" item={now} emphasis />
        ) : (
          <p className="px-4 py-3.5 text-label text-ink-2">지금은 정해진 일정이 없어요.</p>
        )}
        {next && <ItemBlock label="다음" item={next} lead={next.startsIn} />}
      </div>

      <Link
        to={`/trips/${trip.id}`}
        className="-mx-2 mt-3 flex items-center justify-between rounded-md px-2 py-2.5 text-label font-semibold text-ink-2 transition-colors duration-150 hover:bg-subtle hover:text-ink"
      >
        <span className="flex items-center gap-2">
          <CalendarDays size={18} aria-hidden className="text-ink-3" />
          오늘 일정 전체 보기
          <span className="tabular font-normal text-ink-3">· 남은 일정 {remainingToday}건</span>
        </span>
        <ChevronRight size={18} aria-hidden className="text-ink-3" />
      </Link>
    </section>
  );
}

/**
 * 지금/다음 일정 한 칸. 왼쪽 열은 라벨과 시각, 오른쪽은 같은 줄 높이로
 * (다음 일정이면 남은 시간) / 제목 / 장소.
 */
function ItemBlock({
  label,
  item,
  emphasis = false,
  lead,
}: {
  label: string;
  item: HomeItem;
  emphasis?: boolean;
  lead?: string;
}) {
  return (
    <div className={cn("flex gap-4 rounded-lg px-4 py-3.5", emphasis && "bg-primary-soft")}>
      <div className="flex w-16 shrink-0 flex-col">
        <span
          className={cn("text-caption font-semibold", emphasis ? "text-primary-ink" : "text-ink-3")}
        >
          {label}
        </span>
        <span
          className={cn(
            "tabular font-bold whitespace-nowrap",
            emphasis ? "text-title text-primary-ink" : "text-subtitle text-ink",
          )}
        >
          {item.time ?? "—"}
        </span>
      </div>
      <div className="min-w-0 flex-1">
        {lead ? (
          <p className="tabular text-caption font-semibold text-ink-2">{lead}</p>
        ) : (
          <div aria-hidden className="h-[18px]" />
        )}
        <p className={cn("font-semibold text-ink", emphasis ? "text-subtitle" : "text-body")}>
          {item.title}
        </p>
        {item.place && (
          <p className="mt-0.5 flex items-start gap-1 text-label text-ink-3">
            <MapPin size={14} aria-hidden className="mt-[3px] shrink-0" />
            <span className="text-pretty">{item.place}</span>
          </p>
        )}
      </div>
    </div>
  );
}

/* ── 여행 전 ─────────────────────────────────────────────────────── */

function UpcomingCard({ view }: { view: Extract<HomeView, { state: "upcoming" }> }) {
  const { trip, dDay, emptyDays, forecast } = view;
  return (
    <section aria-labelledby="home-trip" className="rounded-xl border border-line p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 id="home-trip" className="text-title font-bold text-ink">
            {trip.name}
          </h1>
          <p className="tabular mt-0.5 text-label text-ink-3">
            {trip.dateRange} · {trip.nights}
          </p>
        </div>
        <p className="tabular shrink-0 text-headline font-bold text-ink">
          <span aria-hidden>D-{dDay}</span>
          <span className="sr-only">출발까지 {dDay}일</span>
        </p>
      </div>

      <div className="mt-5 border-t border-line pt-4">
        <h2 className="text-label font-semibold text-ink-2">{trip.location} 날씨</h2>
        {forecast ? (
          <ul className="mt-3 grid grid-cols-4 divide-x divide-line">
            {forecast.map((d) => {
              const Icon = weatherIcon[d.kind];
              return (
                <li key={d.date} className="flex flex-col items-center gap-1 py-1">
                  <span className="tabular text-caption text-ink-3">
                    {d.date} {d.weekday}
                  </span>
                  <Icon size={22} aria-hidden className="text-ink-2" />
                  <span className="sr-only">{weatherLabel[d.kind]}</span>
                  <span className="tabular text-label font-semibold text-ink">
                    {d.high}° <span className="font-normal text-ink-3">{d.low}°</span>
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-1 text-label text-ink-3">
            출발 10일 전부터 여행 기간 날씨를 보여 드려요.
          </p>
        )}
      </div>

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

const weatherIcon: Record<WeatherKind, LucideIcon> = {
  clear: Sun,
  partly: CloudSun,
  cloudy: Cloud,
  rain: CloudRain,
};
const weatherLabel: Record<WeatherKind, string> = {
  clear: "맑음",
  partly: "구름 조금",
  cloudy: "흐림",
  rain: "비",
};

function WeatherChip({ weather, location }: { weather: Weather; location: string }) {
  const Icon = weatherIcon[weather.kind];
  return (
    <div className="flex shrink-0 items-center gap-2 rounded-md bg-subtle px-3 py-2">
      <Icon size={22} aria-hidden className="text-ink-2" />
      <div className="leading-tight">
        <p className="tabular text-label font-bold text-ink">{weather.tempC}°</p>
        <p className="text-caption text-ink-3">
          {location} · {weather.label}
        </p>
      </div>
    </div>
  );
}
