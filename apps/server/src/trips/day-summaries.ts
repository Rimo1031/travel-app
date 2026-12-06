import type { FamilyScope } from "../auth/index.ts";
import { prisma } from "../db/index.ts";
import { toDbDate } from "./mapping.ts";

// 하루 일정의 AI 요약 저장소. 만드는 일은 day-summaries 모듈(llm)이 하고, 여기서는 가족 범위로 읽고 쓴다.

export type StoredDaySummary = { summary: string; itemsHash: string };

/** 저장된 요약. 여행이 이 가족 것이 아니거나 요약이 없으면 null */
export async function getDaySummary(
  scope: FamilyScope,
  tripId: string,
  date: string,
): Promise<StoredDaySummary | null> {
  const row = await prisma.daySummary.findFirst({
    where: { tripId, date: toDbDate(date), trip: { familyId: scope.familyId } },
    select: { summary: true, itemsHash: true },
  });
  return row;
}

/** 요약을 저장한다 (그날 것이 있으면 바꾼다). 여행이 이 가족 것이 아니면 false */
export async function saveDaySummary(
  scope: FamilyScope,
  tripId: string,
  date: string,
  value: StoredDaySummary,
): Promise<boolean> {
  const trip = await prisma.trip.findFirst({
    where: { id: tripId, familyId: scope.familyId },
    select: { id: true },
  });
  if (!trip) return false;
  const day = toDbDate(date);
  await prisma.daySummary.upsert({
    where: { tripId_date: { tripId: trip.id, date: day } },
    create: { tripId: trip.id, date: day, ...value },
    update: { ...value, createdAt: new Date() },
  });
  return true;
}
