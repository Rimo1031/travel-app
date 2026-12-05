import { MAX_STAYS, type Stay, type StayInput, type StayPatch } from "@travel/shared";
import type { FamilyScope } from "../auth/index.ts";
import { prisma } from "../db/index.ts";
import { TripsRuleError } from "./errors.ts";
import { toStay } from "./mapping.ts";

// 여행의 숙소: 일정의 장소로 바로 쓰는 프리셋. 모든 접근은 여행 → scope.familyId로 한정한다.

export function stayData(input: StayInput) {
  return {
    name: input.name,
    alias: input.alias || null,
    address: input.address ?? null,
    lat: input.lat,
    lng: input.lng,
    mapUrl: input.mapUrl ?? null,
  };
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
      select: { id: true },
    });
    if (!trip) return null;
    const count = await tx.stay.count({ where: { tripId: trip.id } });
    if (count >= MAX_STAYS) {
      throw new TripsRuleError("too_many_stays", `숙소는 여행마다 ${MAX_STAYS}곳까지예요`);
    }
    const row = await tx.stay.create({ data: { tripId: trip.id, ...stayData(input) } });
    return toStay(row);
  });
}

/** 숙소 별칭을 바꾼다 (빈 글자·null이면 지운다). 없으면 null. */
export async function updateStay(
  scope: FamilyScope,
  stayId: string,
  patch: StayPatch,
): Promise<Stay | null> {
  const found = await prisma.stay.findFirst({
    where: { id: stayId, trip: { familyId: scope.familyId } },
    select: { id: true },
  });
  if (!found) return null;
  const row = await prisma.stay.update({
    where: { id: found.id },
    data: { alias: patch.alias || null },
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
