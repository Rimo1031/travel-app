import type { HomeDay, HomeView, Trip } from "@travel/shared";
import type { FamilyScope } from "../auth/index.ts";
import { prisma } from "../db/index.ts";
import { addDays, daysBetween, diffFromHome, localNow } from "./clock.ts";
import { fromDbDate, toDbDate, toTrip } from "./mapping.ts";
import { toTripItems } from "./places.ts";

/**
 * 메인 화면 정보. 각 여행의 '오늘'은 그 여행지 시간대로 계산한다.
 * 진행 중인 여행(오늘이 기간 안)이 있으면 그것, 없으면 가장 가까운 예정 여행, 없으면 none.
 */
export async function getHome(scope: FamilyScope, now: Date = new Date()): Promise<HomeView> {
  const trips = (
    await prisma.trip.findMany({
      where: { familyId: scope.familyId, endDate: { gte: toDbDate(addDays(utcDate(now), -1)) } },
      orderBy: [{ startDate: "asc" }, { createdAt: "asc" }],
    })
  ).map(toTrip);

  const withLocal = trips.map((t) => ({ trip: t, local: localNow(t.timeZone, now) }));
  const current = withLocal.find(
    ({ trip, local }) => trip.startDate <= local.date && local.date <= trip.endDate,
  );
  if (current) return inTrip(scope, current.trip, current.local, now);

  const next = withLocal.find(({ trip, local }) => trip.startDate > local.date);
  if (next) return upcoming(scope, next.trip, next.local, now);

  return { state: "none" };
}

async function inTrip(
  scope: FamilyScope,
  trip: Trip,
  local: ReturnType<typeof localNow>,
  now: Date,
): Promise<HomeView> {
  const isLastDay = local.date === trip.endDate;
  const focus =
    local.hour < 8
      ? "today_preview"
      : local.hour >= 20 && !isLastDay
        ? "tomorrow_preview"
        : "today";

  return {
    state: "in_trip",
    trip: pickTrip(trip),
    dayCount: daysBetween(trip.startDate, trip.endDate) + 1,
    clock: { time: local.time, diffMinutes: diffFromHome(trip.timeZone, now) },
    focus,
    today: await loadDay(trip, local.date),
    tomorrow: isLastDay ? null : await loadDay(trip, addDays(local.date, 1)),
    stay: await stayFor(trip, local.date),
    spentToday: await spentOn(trip, local.date),
    packingReturn: isLastDay ? await packingReturnLeft(scope, trip) : null,
  };
}

async function upcoming(
  scope: FamilyScope,
  trip: Trip,
  local: ReturnType<typeof localNow>,
  now: Date,
): Promise<HomeView> {
  const dDay = daysBetween(local.date, trip.startDate);
  const dayCount = daysBetween(trip.startDate, trip.endDate) + 1;
  const datesWithItems = await prisma.tripItem.groupBy({
    by: ["date"],
    where: { tripId: trip.id },
  });

  return {
    state: "upcoming",
    trip: pickTrip(trip),
    dDay,
    nights: dayCount - 1,
    emptyDays: dayCount - datesWithItems.length,
    clock: { time: local.time, diffMinutes: diffFromHome(trip.timeZone, now) },
    firstDayPreview: dDay === 1 && local.hour >= 20 ? await loadDay(trip, trip.startDate) : null,
    prepSpent: await prepSpentOf(trip),
    packing: await packingLeft(scope, trip),
  };
}

async function loadDay(trip: Trip, date: string): Promise<HomeDay> {
  const rows = await prisma.tripItem.findMany({
    where: { tripId: trip.id, date: toDbDate(date) },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
  });
  return { date, dayIndex: daysBetween(trip.startDate, date) + 1, items: await toTripItems(rows) };
}

/** 그날 쓴 돈 (원화 합계·건수) */
async function spentOn(trip: Trip, date: string) {
  const r = await prisma.expense.aggregate({
    where: { tripId: trip.id, date: toDbDate(date) },
    _sum: { krwAmount: true },
    _count: true,
  });
  return { krw: r._sum.krwAmount ?? 0, count: r._count };
}

/** 여행 준비 경비 (날짜 없는 경비) 원화 합계·건수 */
async function prepSpentOf(trip: Trip) {
  const r = await prisma.expense.aggregate({
    where: { tripId: trip.id, date: null },
    _sum: { krwAmount: true },
    _count: true,
  });
  return { krw: r._sum.krwAmount ?? 0, count: r._count };
}

/** 내 준비물: 체크 안 한 항목 수와 전체 항목 수 */
async function packingLeft(scope: FamilyScope, trip: Trip) {
  const mine = { tripId: trip.id, ownerId: scope.userId };
  const [total, remaining] = await Promise.all([
    prisma.packingItem.count({ where: mine }),
    prisma.packingItem.count({ where: { ...mine, checkedAt: null } }),
  ]);
  return { remaining, total };
}

/** 돌아갈 짐: '할 일'이 아닌 내 준비물 중 돌아올 때 체크 안 한 수. 준비물이 없으면 null */
async function packingReturnLeft(scope: FamilyScope, trip: Trip) {
  // category가 NULL(기타)인 것도 넣어야 하므로 not 대신 OR로 쓴다
  const onReturn = {
    tripId: trip.id,
    ownerId: scope.userId,
    OR: [{ category: null }, { category: { not: "todo" as const } }],
  };
  const [total, remaining] = await Promise.all([
    prisma.packingItem.count({ where: onReturn }),
    prisma.packingItem.count({ where: { ...onReturn, returnCheckedAt: null } }),
  ]);
  return total > 0 ? { remaining, total } : null;
}

/** 그날의 숙소, 없으면 그 전 날들 중 가장 가까운 숙소 */
async function stayFor(trip: Trip, date: string) {
  const row = await prisma.tripItem.findFirst({
    where: { tripId: trip.id, category: "stay", date: { lte: toDbDate(date) } },
    orderBy: [{ date: "desc" }, { position: "desc" }],
  });
  return row ? ((await toTripItems([row]))[0] ?? null) : null;
}

function pickTrip(t: Trip) {
  return {
    id: t.id,
    name: t.name,
    startDate: t.startDate,
    endDate: t.endDate,
    destinationName: t.destinationName,
    timeZone: t.timeZone,
  };
}

function utcDate(now: Date): string {
  return fromDbDate(now);
}
