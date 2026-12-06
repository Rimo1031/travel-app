import type { TripItem } from "@travel/shared";
import { prisma, type TripItemRecord } from "../db/index.ts";
import { toTripItem } from "./mapping.ts";

// 장소 설명(place_description)은 구글 장소 ID마다 하나인 공용 정보다. 가족과 무관하므로 scope 없이 읽는다.
// 일정 항목의 place_id는 지도 링크(query_place_id)에서 꺼내 저장하고, 응답할 때 설명을 이어 붙인다.

/** 구글 지도 링크의 query_place_id (검색으로 고른 장소의 링크). 없으면 null. */
export function placeIdFromMapUrl(mapUrl: string | null | undefined): string | null {
  if (!mapUrl) return null;
  try {
    const id = new URL(mapUrl).searchParams.get("query_place_id");
    return id && /^[A-Za-z0-9_-]+$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

/** 장소 ID들의 설명. 설명이 없는 ID는 맵에 없다. */
export async function placeDescriptions(placeIds: Iterable<string>): Promise<Map<string, string>> {
  const ids = [...new Set(placeIds)];
  if (ids.length === 0) return new Map();
  const rows = await prisma.placeDescription.findMany({
    where: { placeId: { in: ids } },
    select: { placeId: true, description: true },
  });
  return new Map(rows.map((r) => [r.placeId, r.description]));
}

/** 장소 하나의 설명. 없으면 null. */
export async function getPlaceDescription(placeId: string): Promise<string | null> {
  return (await placeDescriptions([placeId])).get(placeId) ?? null;
}

/** 장소 설명을 저장한다 (있으면 바꾼다). 공용 정보라 로그인한 누구나 쓸 수 있다. */
export async function setPlaceDescription(placeId: string, description: string): Promise<string> {
  const row = await prisma.placeDescription.upsert({
    where: { placeId },
    create: { placeId, description },
    update: { description },
  });
  return row.description;
}

/**
 * 설명이 아직 없을 때만 저장한다 (있으면 그대로 둔다: 사람이 쓴 설명을 덮지 않는다).
 * 새로 저장했으면 true.
 */
export async function addPlaceDescriptionIfMissing(
  placeId: string,
  description: string,
): Promise<boolean> {
  const { count } = await prisma.placeDescription.createMany({
    data: [{ placeId, description }],
    skipDuplicates: true,
  });
  return count > 0;
}

/** 장소 설명을 지운다. 없었으면 false. */
export async function deletePlaceDescription(placeId: string): Promise<boolean> {
  const { count } = await prisma.placeDescription.deleteMany({ where: { placeId } });
  return count > 0;
}

/** 일정 행들을 응답 형태로: 장소 설명을 한 번에 찾아 붙인다. */
export async function toTripItems(rows: TripItemRecord[]): Promise<TripItem[]> {
  const descriptions = await placeDescriptions(rows.flatMap((r) => (r.placeId ? [r.placeId] : [])));
  return rows.map((r) => toTripItem(r, r.placeId ? descriptions.get(r.placeId) : undefined));
}
