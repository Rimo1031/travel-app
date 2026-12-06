import type { Stay, TripItem } from "./trip.ts";

/*
 * 하루 일정의 앞뒤에 기본으로 보여 주는 숙소 줄 ("숙소에서 출발" / "숙소로 돌아가기"). DB에 저장하지 않는다.
 * - 첫날: 끝에 돌아가기만 / 중간 날: 앞에 출발, 끝에 돌아가기 / 마지막 날: 앞에 출발만
 * - 그날 첫(마지막) 일정이 이미 숙소 일정이면 그 쪽 줄은 붙이지 않는다. 일정이 없는 날은 붙이지 않는다.
 * - 그 밤의 숙소: 묵는 기간(체크인 ≤ 그 밤 < 체크아웃)에 그 밤이 들어가는 저장한 숙소
 *   → 그날이나 그 전 날의 가장 가까운 숙소 일정 → 없으면 여행의 첫 숙소 일정
 *   → 없으면 저장한 숙소가 하나뿐일 때 그 숙소 → 그래도 모르면 null (숙소 미정)
 */

/** 숙소 줄에 보일 장소 (일정 항목과 같은 이름의 필드: 지도·길찾기를 그대로 쓴다) */
export type StayPlace = Pick<
  TripItem,
  "title" | "placeName" | "address" | "placeLat" | "placeLng" | "placeId" | "mapUrl"
>;

/** null이면 그 줄이 없다. place가 null이면 숙소를 아직 모른다 */
export type DayBookends = {
  depart: { place: StayPlace | null } | null;
  return: { place: StayPlace | null } | null;
};

function hasPlace(i: TripItem): boolean {
  return Boolean(i.placeName || i.address || (i.placeLat != null && i.placeLng != null));
}

function fromItem(i: TripItem): StayPlace {
  return {
    title: i.title,
    placeName: i.placeName,
    address: i.address,
    placeLat: i.placeLat,
    placeLng: i.placeLng,
    placeId: i.placeId,
    mapUrl: i.mapUrl,
  };
}

/** 구글 지도 링크의 query_place_id (검색으로 고른 숙소의 링크) */
function placeIdOf(mapUrl: string | null): string | null {
  // shared는 DOM·Node 타입 없이 빌드한다 (URL 없음): 쿼리 문자열에서 바로 꺼낸다
  return mapUrl?.match(/[?&]query_place_id=([A-Za-z0-9_-]+)/)?.[1] ?? null;
}

function fromStay(s: Stay): StayPlace {
  return {
    title: s.alias?.trim() || s.name,
    placeName: s.name,
    address: s.address,
    placeLat: s.lat,
    placeLng: s.lng,
    placeId: placeIdOf(s.mapUrl),
    mapUrl: s.mapUrl,
  };
}

/** 그 밤(night 날짜)에 묵는 숙소. 모르면 null */
export function stayForNight(night: string, items: TripItem[], stays: Stay[]): StayPlace | null {
  // 기간이 정해진 숙소가 먼저 (여러 곳이 겹치면 먼저 저장한 숙소)
  const booked = stays.find(
    (s) => s.checkIn !== null && s.checkOut !== null && s.checkIn <= night && night < s.checkOut,
  );
  if (booked) return fromStay(booked);
  const stayItems = items
    .filter((i) => i.category === "stay" && hasPlace(i))
    .sort((a, b) => (a.date === b.date ? a.position - b.position : a.date < b.date ? -1 : 1));
  const before = stayItems.filter((i) => i.date <= night).at(-1);
  if (before) return fromItem(before);
  const first = stayItems[0];
  if (first) return fromItem(first);
  const only = stays.length === 1 ? stays[0] : undefined;
  return only ? fromStay(only) : null;
}

function previousDate(date: string): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
}

/**
 * @param date 이 날
 * @param dayItems 이 날의 일정 (순서대로)
 * @param allItems 여행 전체 일정 (숙소 일정을 찾는다)
 */
export function dayBookends(input: {
  startDate: string;
  endDate: string;
  date: string;
  dayItems: TripItem[];
  allItems: TripItem[];
  stays: Stay[];
}): DayBookends {
  const { startDate, endDate, date, dayItems, allItems, stays } = input;
  if (dayItems.length === 0) return { depart: null, return: null };
  const first = dayItems[0];
  const last = dayItems.at(-1);
  const depart =
    date > startDate && first?.category !== "stay"
      ? { place: stayForNight(previousDate(date), allItems, stays) }
      : null;
  const ret =
    date < endDate && last?.category !== "stay"
      ? { place: stayForNight(date, allItems, stays) }
      : null;
  return { depart, return: ret };
}
