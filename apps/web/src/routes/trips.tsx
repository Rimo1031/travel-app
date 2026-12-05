import { useQuery } from "@tanstack/react-query";
import { type TripSummary, tripListSchema } from "@travel/shared";
import { CalendarPlus, ChevronRight, MapPin, Plus } from "lucide-react";
import { Link, useNavigate } from "react-router";
import { apiGet } from "../api.ts";
import { Button } from "../ui/button.tsx";
import { Badge, EmptyState, Notice, Skeleton } from "../ui/feedback.tsx";
import { formatDate, tripDates } from "../ui/trip-item.tsx";

/*
 * 여행 목록: /trips (하단 탭 '일정')
 * 진행 중 → 다가오는 여행(가까운 순) → 지난 여행(최근 순). 진행 여부는 여행지 현지 날짜로 정한다.
 */

type Phase = "now" | "upcoming" | "past";

export function TripsPage() {
  const navigate = useNavigate();
  const trips = useQuery({
    queryKey: ["trips"],
    queryFn: async () => (await apiGet("/api/trips", tripListSchema)).trips,
  });

  const groups = groupTrips(trips.data ?? []);

  return (
    <main className="mx-auto max-w-2xl px-5 pt-6 pb-10 md:px-8 md:pt-10">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-headline font-bold text-ink">여행</h1>
        <Button icon={Plus} onClick={() => navigate("/trips/new")}>
          새 여행
        </Button>
      </div>

      {trips.isPending && <ListSkeleton />}
      {trips.isError && (
        <div className="mt-6">
          <Notice
            tone="danger"
            title="여행 목록을 불러오지 못했어요"
            action={
              <Button size="sm" variant="ghost" onClick={() => trips.refetch()}>
                다시 시도
              </Button>
            }
          />
        </div>
      )}
      {trips.data?.length === 0 && (
        <div className="mt-6">
          <EmptyState
            icon={<CalendarPlus size={24} aria-hidden />}
            title="아직 여행이 없어요"
            description="여행 이름과 날짜만 정하면 날짜별 일정표가 생기고, 가족과 함께 채울 수 있어요."
            action={
              <Button size="lg" icon={Plus} onClick={() => navigate("/trips/new")}>
                첫 여행 만들기
              </Button>
            }
          />
        </div>
      )}

      <TripGroup title="진행 중" trips={groups.now} phase="now" />
      <TripGroup title="다가오는 여행" trips={groups.upcoming} phase="upcoming" />
      <TripGroup title="지난 여행" trips={groups.past} phase="past" />
    </main>
  );
}

function TripGroup({ title, trips, phase }: { title: string; trips: TripSummary[]; phase: Phase }) {
  if (trips.length === 0) return null;
  const id = `trips-${phase}`;
  return (
    <section aria-labelledby={id} className="mt-8">
      <h2 id={id} className="text-label font-semibold text-ink-2">
        {title} <span className="tabular font-normal text-ink-3">{trips.length}</span>
      </h2>
      <ul className="mt-2 flex flex-col">
        {trips.map((t) => (
          <li key={t.id} className="border-b border-line last:border-b-0">
            <TripRow trip={t} phase={phase} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function TripRow({ trip, phase }: { trip: TripSummary; phase: Phase }) {
  const days = tripDates(trip.startDate, trip.endDate).length;
  const today = localToday(trip.timeZone);
  const badge =
    phase === "now" ? (
      <Badge tone="strong">{tripDates(trip.startDate, today).length}일차</Badge>
    ) : phase === "upcoming" ? (
      <Badge tone="primary">D-{daysBetween(today, trip.startDate)}</Badge>
    ) : null;

  return (
    <Link
      to={`/trips/${trip.id}`}
      className="-mx-2 flex items-center gap-3 rounded-md px-2 py-3.5 transition-colors duration-150 hover:bg-subtle"
    >
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2">
          <span
            className={`truncate text-body font-semibold ${phase === "past" ? "text-ink-2" : "text-ink"}`}
          >
            {trip.name}
          </span>
          {badge}
        </p>
        <p className="tabular mt-0.5 text-label text-ink-3">
          {formatDate(trip.startDate, false)} – {formatDate(trip.endDate, false)} ·{" "}
          {days === 1 ? "당일" : `${days - 1}박 ${days}일`}
        </p>
        <p className="mt-0.5 flex items-center gap-1 text-label text-ink-3">
          <MapPin size={14} aria-hidden className="shrink-0" />
          <span className="truncate">{trip.destinationName}</span>
          <span aria-hidden>·</span>
          <span className="tabular shrink-0">일정 {trip.itemCount}개</span>
        </p>
      </div>
      <ChevronRight size={18} aria-hidden className="shrink-0 text-ink-3" />
    </Link>
  );
}

/* ── 분류 ────────────────────────────────────────────────────────── */

function groupTrips(trips: TripSummary[]): Record<Phase, TripSummary[]> {
  const out: Record<Phase, TripSummary[]> = { now: [], upcoming: [], past: [] };
  for (const t of trips) {
    const today = localToday(t.timeZone);
    const phase: Phase = today < t.startDate ? "upcoming" : today > t.endDate ? "past" : "now";
    out[phase].push(t);
  }
  out.now.sort((a, b) => a.startDate.localeCompare(b.startDate));
  out.upcoming.sort((a, b) => a.startDate.localeCompare(b.startDate));
  out.past.sort((a, b) => b.endDate.localeCompare(a.endDate));
  return out;
}

/** 여행지 시간대의 오늘 "YYYY-MM-DD" */
function localToday(timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

function ListSkeleton() {
  return (
    <div role="status" aria-label="여행 목록을 불러오는 중" className="mt-8 flex flex-col gap-5">
      {[0, 1, 2].map((i) => (
        <div key={i} className="space-y-2">
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-4 w-1/3" />
        </div>
      ))}
    </div>
  );
}
