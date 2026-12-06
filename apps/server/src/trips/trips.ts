import { guessCurrency, type Trip, type TripInput, type TripSummary } from "@travel/shared";
import type { FamilyScope } from "../auth/index.ts";
import { prisma } from "../db/index.ts";
import { toDbDate, toTrip } from "./mapping.ts";
import { assertStayInTrip, stayData } from "./stays.ts";

// 모든 쿼리는 scope.familyId로 한정한다. 다른 가족의 여행 ID를 받으면 '없음'(null/false)으로 답한다.

/** 가족의 여행 전체(일정 개수 포함). 시작일이 늦은 순. */
export async function listTrips(scope: FamilyScope): Promise<TripSummary[]> {
  const rows = await prisma.trip.findMany({
    where: { familyId: scope.familyId },
    orderBy: [{ startDate: "desc" }, { createdAt: "desc" }],
    include: { _count: { select: { items: true } } },
  });
  return rows.map(({ _count, ...row }) => ({ ...toTrip(row), itemCount: _count.items }));
}

export async function getTrip(scope: FamilyScope, tripId: string): Promise<Trip | null> {
  const row = await prisma.trip.findFirst({ where: { id: tripId, familyId: scope.familyId } });
  return row ? toTrip(row) : null;
}

export async function createTrip(scope: FamilyScope, input: TripInput): Promise<Trip> {
  for (const stay of input.stays ?? []) assertStayInTrip(input, stay);
  const row = await prisma.trip.create({
    data: {
      familyId: scope.familyId,
      createdById: scope.userId,
      ...tripData(input),
      currency: input.currency ?? guessCurrency(input.timeZone),
      fxRate: input.fxRate ?? null,
      ...(input.stays?.length ? { stays: { create: input.stays.map(stayData) } } : {}),
    },
  });
  return toTrip(row);
}

/**
 * 여행 전체를 새 값으로 바꾼다. 같은 트랜잭션에서
 * 1) 시작일이 바뀐 만큼 모든 일정의 날짜를 함께 옮기고 (n일차는 그대로 n일차)
 * 2) 새 기간 밖으로 밀려난 일정·경비(기간이 짧아져 없어진 일차)를 지운다.
 * 현지 통화·내 환율은 입력에 있을 때만 바꾼다 (지난 경비의 원화 금액은 그대로).
 * 지울지 확인은 화면에서 먼저 한다.
 */
export async function updateTrip(
  scope: FamilyScope,
  tripId: string,
  input: TripInput,
): Promise<{ trip: Trip; removedItemCount: number; removedExpenseCount: number } | null> {
  return prisma.$transaction(async (tx) => {
    const found = await tx.trip.findFirst({
      where: { id: tripId, familyId: scope.familyId },
      select: { id: true, startDate: true },
    });
    if (!found) return null;

    const data = tripData(input);
    const shift = Math.round((data.startDate.getTime() - found.startDate.getTime()) / 86_400_000);
    if (shift !== 0) {
      await tx.$executeRaw`UPDATE "trip_item" SET "date" = "date" + ${shift}::int WHERE "trip_id" = ${found.id}`;
      await tx.$executeRaw`UPDATE "expense" SET "date" = "date" + ${shift}::int WHERE "trip_id" = ${found.id}`;
    }
    const row = await tx.trip.update({
      where: { id: found.id },
      data: {
        ...data,
        ...(input.currency ? { currency: input.currency } : {}),
        ...(input.fxRate !== undefined ? { fxRate: input.fxRate } : {}),
      },
    });
    const outside = { OR: [{ date: { lt: data.startDate } }, { date: { gt: data.endDate } }] };
    const removedExpenses = await tx.expense.deleteMany({
      where: { tripId: found.id, ...outside },
    });
    const removed = await tx.tripItem.deleteMany({
      where: {
        tripId: found.id,
        OR: [{ date: { lt: data.startDate } }, { date: { gt: data.endDate } }],
      },
    });
    return {
      trip: toTrip(row),
      removedItemCount: removed.count,
      removedExpenseCount: removedExpenses.count,
    };
  });
}

/** 여행과 그 일정·대화를 모두 지운다. 없으면 false. */
export async function deleteTrip(scope: FamilyScope, tripId: string): Promise<boolean> {
  const { count } = await prisma.trip.deleteMany({
    where: { id: tripId, familyId: scope.familyId },
  });
  return count > 0;
}

function tripData(input: TripInput) {
  return {
    name: input.name,
    startDate: toDbDate(input.startDate),
    endDate: toDbDate(input.endDate),
    destinationName: input.destinationName,
    destinationLat: input.destinationLat ?? null,
    destinationLng: input.destinationLng ?? null,
    timeZone: input.timeZone,
  };
}
