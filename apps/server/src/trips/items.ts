import type {
  TripItem,
  TripItemBulkInput,
  TripItemInput,
  TripItemMove,
  TripItemPatch,
} from "@travel/shared";
import type { FamilyScope } from "../auth/index.ts";
import { prisma, type TripItemRecord } from "../db/index.ts";
import { TripsRuleError } from "./errors.ts";
import { fromDbDate, toDbDate } from "./mapping.ts";
import { placeIdFromMapUrl, toTripItems } from "./places.ts";

// 일정 항목은 시각 없이 날짜 안의 position으로 정렬한다. 같은 날짜 안에서 0부터 차례로 둔다.
// 모든 접근은 항목 → 여행 → scope.familyId로 한정한다.

const itemOrder = [
  { date: "asc" as const },
  { position: "asc" as const },
  { createdAt: "asc" as const },
];

/** 여행의 일정 항목. date를 주면 그날만. 여행이 없으면 null. */
export async function listItems(
  scope: FamilyScope,
  tripId: string,
  date?: string,
): Promise<TripItem[] | null> {
  const trip = await findTrip(scope, tripId);
  if (!trip) return null;
  const rows = await prisma.tripItem.findMany({
    where: { tripId: trip.id, ...(date ? { date: toDbDate(date) } : {}) },
    orderBy: itemOrder,
  });
  return toTripItems(rows);
}

/** 그날의 맨 뒤에 추가한다. 여행이 없으면 null. 날짜가 여행 기간 밖이면 TripsRuleError. */
export async function createItem(
  scope: FamilyScope,
  tripId: string,
  input: TripItemInput,
): Promise<TripItem | null> {
  const row = await prisma.$transaction(async (tx) => {
    const trip = await tx.trip.findFirst({ where: { id: tripId, familyId: scope.familyId } });
    if (!trip) return null;
    assertInTrip(trip, input.date);

    const date = toDbDate(input.date);
    const last = await tx.tripItem.aggregate({
      where: { tripId: trip.id, date },
      _max: { position: true },
    });
    const row = await tx.tripItem.create({
      data: {
        tripId: trip.id,
        date,
        position: (last._max.position ?? -1) + 1,
        title: input.title,
        category: input.category ?? null,
        placeName: input.placeName ?? null,
        address: input.address ?? null,
        placeLat: input.placeLat ?? null,
        placeLng: input.placeLng ?? null,
        mapUrl: input.mapUrl ?? null,
        placeId: placeIdFromMapUrl(input.mapUrl),
        memo: input.memo ?? null,
        createdById: scope.userId,
        updatedById: scope.userId,
      },
    });
    return row;
  });
  return row ? ((await toTripItems([row]))[0] ?? null) : null;
}

/**
 * 같은 날짜 맨 뒤에 여러 항목을 순서대로 추가한다. 한 트랜잭션이라 전부 들어가거나 하나도 안 들어간다.
 * 여행이 없으면 null. 날짜가 여행 기간 밖이면 TripsRuleError.
 */
export async function createItems(
  scope: FamilyScope,
  tripId: string,
  input: TripItemBulkInput,
): Promise<TripItem[] | null> {
  const rows = await prisma.$transaction(async (tx) => {
    const trip = await tx.trip.findFirst({ where: { id: tripId, familyId: scope.familyId } });
    if (!trip) return null;
    assertInTrip(trip, input.date);

    const date = toDbDate(input.date);
    const last = await tx.tripItem.aggregate({
      where: { tripId: trip.id, date },
      _max: { position: true },
    });
    const start = (last._max.position ?? -1) + 1;
    const created: TripItemRecord[] = [];
    for (const [i, item] of input.items.entries()) {
      const row = await tx.tripItem.create({
        data: {
          tripId: trip.id,
          date,
          position: start + i,
          title: item.title,
          category: item.category ?? null,
          placeName: item.placeName ?? null,
          address: item.address ?? null,
          placeLat: item.placeLat ?? null,
          placeLng: item.placeLng ?? null,
          mapUrl: item.mapUrl ?? null,
          placeId: placeIdFromMapUrl(item.mapUrl),
          memo: item.memo ?? null,
          createdById: scope.userId,
          updatedById: scope.userId,
        },
      });
      created.push(row);
    }
    return created;
  });
  return rows && toTripItems(rows);
}

/** 빠진 필드는 그대로 두고 고친다. 항목이 없으면 null. */
export async function updateItem(
  scope: FamilyScope,
  itemId: string,
  patch: TripItemPatch,
): Promise<TripItem | null> {
  const row = await prisma.$transaction(async (tx) => {
    const found = await tx.tripItem.findFirst({
      where: { id: itemId, trip: { familyId: scope.familyId } },
      select: { id: true },
    });
    if (!found) return null;
    return tx.tripItem.update({
      where: { id: found.id },
      data: {
        ...patch,
        // 지도 링크를 바꾸면 장소 ID도 따라간다
        ...(patch.mapUrl !== undefined ? { placeId: placeIdFromMapUrl(patch.mapUrl) } : {}),
        updatedById: scope.userId,
      },
    });
  });
  return row ? ((await toTripItems([row]))[0] ?? null) : null;
}

/**
 * 방문함 체크(visited=true)·해제(false). 방문은 그날 순서대로라고 본다:
 * - 체크: 이 일정과 그날 앞순서의 체크 안 된 일정을 함께 체크한다 (결과는 늘 "처음부터 이 일정까지 감").
 * - 해제: 이 일정과 그날 뒷순서 일정의 방문함을 함께 해제한다 (결과는 늘 "이 일정부터 끝까지 안 감").
 * 멱등: 이미 그 상태인 일정은 바꾸지 않는다. 일정마다 조건부 갱신이라 가족이 동시에 불러도
 * 처음 체크한 시각·사람이 남고 서로 덮어쓰지 않는다.
 * 방문 표시는 일정 편집이 아니므로 updatedAt·updatedBy는 그대로 둔다. 항목이 없으면 null.
 */
export async function setItemVisited(
  scope: FamilyScope,
  itemId: string,
  visited: boolean,
): Promise<TripItem | null> {
  const found = await prisma.tripItem.findFirst({
    where: { id: itemId, trip: { familyId: scope.familyId } },
    select: { id: true, tripId: true, date: true, updatedAt: true },
  });
  if (!found) return null;
  const day = await prisma.tripItem.findMany({
    where: { tripId: found.tripId, date: found.date },
    orderBy: itemOrder,
    select: { id: true, updatedAt: true, visitedAt: true },
  });
  const at = day.findIndex((i) => i.id === found.id);
  if (visited) {
    // 처음부터 이 일정까지 (아직 체크 안 된 것만)
    const targets = day.slice(0, at + 1).filter((i) => i.visitedAt === null);
    const now = new Date();
    await prisma.$transaction(
      targets.map((t) =>
        prisma.tripItem.updateMany({
          where: { id: t.id, visitedAt: null },
          data: { visitedAt: now, visitedById: scope.userId, updatedAt: t.updatedAt },
        }),
      ),
    );
  } else {
    // 이 일정부터 끝까지 (체크된 것만)
    const targets = day.slice(Math.max(at, 0)).filter((i) => i.visitedAt !== null);
    await prisma.$transaction(
      targets.map((t) =>
        prisma.tripItem.updateMany({
          where: { id: t.id, visitedAt: { not: null } },
          data: { visitedAt: null, visitedById: null, updatedAt: t.updatedAt },
        }),
      ),
    );
  }
  const row = await prisma.tripItem.findUnique({ where: { id: found.id } });
  return row ? ((await toTripItems([row]))[0] ?? null) : null;
}

/** 항목을 지운다. 없으면 false. 남은 항목의 순서 번호는 비어도 정렬에는 문제없다. */
export async function deleteItem(scope: FamilyScope, itemId: string): Promise<boolean> {
  const { count } = await prisma.tripItem.deleteMany({
    where: { id: itemId, trip: { familyId: scope.familyId } },
  });
  return count > 0;
}

/**
 * 항목을 move.date의 move.index번째로 옮긴다(다른 날로 옮기기 포함).
 * 옮긴 날과 원래 날의 순서를 0부터 다시 매긴다. 옮긴 뒤 그날의 목록을 돌려준다. 항목이 없으면 null.
 * 다른 날로 옮기면 방문함 체크를 풀고, 연결된 경비의 날짜도 새 날로 옮긴다 (준비 경비는 일정에 연결되지 않는다).
 */
export async function moveItem(
  scope: FamilyScope,
  itemId: string,
  move: TripItemMove,
): Promise<TripItem[] | null> {
  const rows = await prisma.$transaction(async (tx) => {
    const item = await tx.tripItem.findFirst({
      where: { id: itemId, trip: { familyId: scope.familyId } },
      include: { trip: true },
    });
    if (!item) return null;
    assertInTrip(item.trip, move.date);

    const fromDate = item.date;
    const toDate = toDbDate(move.date);
    const sameDay = fromDbDate(fromDate) === move.date;

    const targetIds = (
      await tx.tripItem.findMany({
        where: { tripId: item.tripId, date: toDate, id: { not: item.id } },
        orderBy: itemOrder,
        select: { id: true },
      })
    ).map((r) => r.id);
    targetIds.splice(Math.min(move.index, targetIds.length), 0, item.id);

    for (const [position, id] of targetIds.entries()) {
      await tx.tripItem.update({
        where: { id },
        data:
          id !== item.id
            ? { position }
            : sameDay
              ? { position, updatedById: scope.userId }
              : {
                  date: toDate,
                  position,
                  visitedAt: null,
                  visitedById: null,
                  updatedById: scope.userId,
                },
      });
    }

    if (!sameDay) {
      await tx.expense.updateMany({
        where: { tripItemId: item.id },
        data: { date: toDate, updatedById: scope.userId },
      });

      const sourceIds = await tx.tripItem.findMany({
        where: { tripId: item.tripId, date: fromDate },
        orderBy: itemOrder,
        select: { id: true },
      });
      for (const [position, { id }] of sourceIds.entries()) {
        await tx.tripItem.update({ where: { id }, data: { position } });
      }
    }

    return tx.tripItem.findMany({
      where: { tripId: item.tripId, date: toDate },
      orderBy: itemOrder,
    });
  });
  return rows && toTripItems(rows);
}

async function findTrip(scope: FamilyScope, tripId: string) {
  return prisma.trip.findFirst({
    where: { id: tripId, familyId: scope.familyId },
    select: { id: true },
  });
}

export function assertInTrip(trip: { startDate: Date; endDate: Date }, date: string) {
  if (date < fromDbDate(trip.startDate) || date > fromDbDate(trip.endDate)) {
    throw new TripsRuleError(
      "date_out_of_range",
      `여행 기간(${fromDbDate(trip.startDate)}–${fromDbDate(trip.endDate)}) 밖의 날짜예요: ${date}`,
    );
  }
}
