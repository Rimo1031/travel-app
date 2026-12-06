import type { TripItem } from "./trip.ts";

/*
 * 현재 위치와 오늘 일정으로 "진행 중"·"다음 일정"을 고른다 (화면에서만 쓴다: 위치는 서버로 보내지 않는다).
 * 규칙:
 * 1. 좌표가 있는 일정 중 가장 가까운 곳이 NEAR_METERS 안이면 그 일정이 진행 중, 목록에서 그다음이 다음 일정.
 * 2. 어디에서도 멀면 이동 중: 진행 중은 없고, 마지막으로 들른 일정의 다음이 다음 일정.
 * 3. 지나온 일정은 다시 고르지 않는다 (reachedId 이전 일정은 후보에서 뺀다). 떠난 곳이 더 가까워도 뒤로 튀지 않게.
 * 4. 아직 아무 데도 안 들렀을 때 숙소 근처면(아침) 숙소가 진행 중, 첫 일정이 다음 일정.
 *    숙소 일정은 보통 그날 목록 끝에 있어서, 아침에 숙소를 "들른 것"으로 치면 하루 일정을 모두 건너뛴다.
 */

export const NEAR_METERS = 300;

export type LatLng = { lat: number; lng: number };

export type NowNext = {
  /** 진행 중 (장소 근처에 있을 때). 이동 중이면 null */
  current: TripItem | null;
  /** 다음 일정. 오늘 남은 일정이 없으면 null */
  next: TripItem | null;
  /** 이동 중일 때 마지막으로 들른 일정 (출발한 곳) */
  leftFrom: TripItem | null;
  /** 들른 것으로 기록할 일정 ID (다음 계산의 reachedId). 바뀌지 않았으면 입력과 같다 */
  reachedId: string | null;
};

/** 두 좌표 사이 거리 (미터, 하버사인) */
export function distanceMeters(a: LatLng, b: LatLng): number {
  const R = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function coordsOf(item: TripItem): LatLng | null {
  return item.placeLat != null && item.placeLng != null
    ? { lat: item.placeLat, lng: item.placeLng }
    : null;
}

/**
 * @param items 오늘 일정 (순서대로)
 * @param here 현재 위치
 * @param reachedId 오늘 마지막으로 들른 일정 ID (없으면 null). 목록에 없으면 없는 것으로 본다
 * @param lastNightStay 어젯밤 숙소 (오늘 목록에 없을 수 있다)
 */
export function pickNowNext(
  items: TripItem[],
  here: LatLng,
  reachedId: string | null,
  lastNightStay: TripItem | null = null,
): NowNext {
  const reached = reachedId ? items.findIndex((i) => i.id === reachedId) : -1;
  const started = reached >= 0;

  // 가장 가까운 후보: 들른 곳과 그 뒤 일정 (+ 아직 출발 전이면 어젯밤 숙소)
  let best: { item: TripItem; index: number; meters: number } | null = null;
  const consider = (item: TripItem, index: number) => {
    const c = coordsOf(item);
    if (!c) return;
    const meters = distanceMeters(here, c);
    if (!best || meters < best.meters) best = { item, index, meters };
  };
  items.forEach((item, index) => {
    if (index >= Math.max(reached, 0)) consider(item, index);
  });
  if (!started && lastNightStay && !items.some((i) => i.id === lastNightStay.id)) {
    consider(lastNightStay, -1);
  }
  const near = best as { item: TripItem; index: number; meters: number } | null;

  if (near && near.meters <= NEAR_METERS) {
    // 출발 전에 숙소 근처: 숙소가 진행 중, 첫 일정(숙소가 아닌)이 다음
    if (!started && (near.index === -1 || near.item.category === "stay")) {
      const first = items.find((i) => i.category !== "stay") ?? null;
      return { current: near.item, next: first, leftFrom: null, reachedId: null };
    }
    return {
      current: near.item,
      next: items[near.index + 1] ?? null,
      leftFrom: null,
      reachedId: near.item.id,
    };
  }

  // 이동 중
  return {
    current: null,
    next: items[reached + 1] ?? null,
    leftFrom: started ? (items[reached] ?? null) : null,
    reachedId: started ? (reachedId ?? null) : null,
  };
}

/**
 * 오늘 일정을 다 돌았는지: 마지막 일정까지 들렀고 남은 일정이 없으며,
 * 마지막 장소를 떠났거나(이동 중) 숙소에 있다. 마지막 장소에 아직 있으면 진행 중으로 본다.
 */
export function isDayDone(r: NowNext): boolean {
  return (
    r.reachedId !== null && r.next === null && (r.current === null || r.current.category === "stay")
  );
}
