import { MAX_STAYS, type Stay, type StayInput, type StayPatch } from "@travel/shared";
import type { FamilyScope } from "../auth/index.ts";
import { prisma } from "../db/index.ts";
import { TripsRuleError } from "./errors.ts";
import { fromDbDate, toDbDate, toStay } from "./mapping.ts";

// 여행의 숙소: 일정의 장소로 바로 쓰는 프리셋. 모든 접근은 여행 → scope.familyId로 한정한다.

export function stayData(input: StayInput) {
  return {
    name: input.name,
    alias: input.alias || null,
    address: input.address ?? null,
    lat: input.lat,
    lng: input.lng,
    mapUrl: input.mapUrl ?? null,
    checkIn: input.checkIn ? toDbDate(input.checkIn) : null,
    checkOut: input.checkOut ? toDbDate(input.checkOut) : null,
  };
}

/**
 * 묵는 기간이 여행 기간 안인지 (체크인 ≥ 첫날, 체크아웃 ≤ 마지막 날). 기간이 없으면 통과.
 * 체크인·체크아웃 순서와 짝은 입력 스키마와 DB CHECK가 본다.
 */
export function assertStayInTrip(
  trip: { startDate: string; endDate: string },
  period: { checkIn?: string | null; checkOut?: string | null },
) {
  if (!period.checkIn || !period.checkOut) return;
  if (period.checkIn < trip.startDate || period.checkOut > trip.endDate) {
    throw new TripsRuleError(
      "stay_out_of_range",
      `숙소 기간은 여행 기간(${trip.startDate}–${trip.endDate}) 안이어야 해요: ${period.checkIn}–${period.checkOut}`,
    );
  }
}

/** 여행의 숙소 (추가한 순). 여행이 없으면 null. */
export async function listStays(scope: FamilyScope, tripId: string): Promise<Stay[] | null> {
  const trip = await prisma.trip.findFirst({
    where: { id: tripId, familyId: scope.familyId },
    select: { id: true },
  });
  if (!trip) return null;
  const rows = await prisma.stay.findMany({
    where: { tripId: trip.id },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  return rows.map(toStay);
}

/** 숙소를 추가한다. 여행이 없으면 null, 이미 MAX_STAYS개면 TripsRuleError. */
export async function createStay(
  scope: FamilyScope,
  tripId: string,
  input: StayInput,
): Promise<Stay | null> {
  return prisma.$transaction(async (tx) => {
    const trip = await tx.trip.findFirst({
      where: { id: tripId, familyId: scope.familyId },
      select: { id: true, startDate: true, endDate: true },
    });
    if (!trip) return null;
    assertStayInTrip(
      { startDate: fromDbDate(trip.startDate), endDate: fromDbDate(trip.endDate) },
      input,
    );
    const count = await tx.stay.count({ where: { tripId: trip.id } });
    if (count >= MAX_STAYS) {
      throw new TripsRuleError("too_many_stays", `숙소는 여행마다 ${MAX_STAYS}곳까지예요`);
    }
    const row = await tx.stay.create({ data: { tripId: trip.id, ...stayData(input) } });
    return toStay(row);
  });
}

/**
 * 숙소의 별칭(빈 글자·null이면 지운다)·묵는 기간(둘 다 null이면 지운다)을 바꾼다. 빠진 필드는 그대로.
 * 없으면 null, 기간이 여행 밖이면 TripsRuleError.
 */
export async function updateStay(
  scope: FamilyScope,
  stayId: string,
  patch: StayPatch,
): Promise<Stay | null> {
  const found = await prisma.stay.findFirst({
    where: { id: stayId, trip: { familyId: scope.familyId } },
    select: { id: true, trip: { select: { startDate: true, endDate: true } } },
  });
  if (!found) return null;
  assertStayInTrip(
    { startDate: fromDbDate(found.trip.startDate), endDate: fromDbDate(found.trip.endDate) },
    patch,
  );
  const row = await prisma.stay.update({
    where: { id: found.id },
    data: {
      ...(patch.alias !== undefined ? { alias: patch.alias || null } : {}),
      ...(patch.checkIn !== undefined
        ? {
            checkIn: patch.checkIn ? toDbDate(patch.checkIn) : null,
            checkOut: patch.checkOut ? toDbDate(patch.checkOut) : null,
          }
        : {}),
    },
  });
  return toStay(row);
}

/** 숙소를 지운다 (이 숙소로 채운 일정의 장소는 그대로 둔다). 없으면 false. */
export async function deleteStay(scope: FamilyScope, stayId: string): Promise<boolean> {
  const { count } = await prisma.stay.deleteMany({
    where: { id: stayId, trip: { familyId: scope.familyId } },
  });
  return count > 0;
}
