import { distanceMeters, isDayDone, NEAR_METERS, pickNowNext, type TripItem } from "@travel/shared";
import { describe, expect, test } from "vitest";

// 고베 하루 일정 (숙소는 목록 끝). 위도 0.001° ≈ 111m
let seq = 0;
function item(title: string, lat: number | null, lng: number | null, over: Partial<TripItem> = {}) {
  seq += 1;
  return {
    id: `00000000-0000-4000-8000-${String(seq).padStart(12, "0")}`,
    tripId: "trip123456",
    date: "2027-03-01",
    position: seq,
    title,
    category: "sight",
    placeName: title,
    address: null,
    placeLat: lat,
    placeLng: lng,
    mapUrl: null,
    placeId: null,
    placeDescription: null,
    memo: null,
    visitedAt: null,
    updatedAt: "2027-01-01T00:00:00.000Z",
    ...over,
  } satisfies TripItem;
}

const shrine = item("이쿠타 신사", 34.6959, 135.1916);
const lunch = item("점심 (직접 입력)", null, null, { category: "meal" });
const kitano = item("기타노이진칸", 34.7003, 135.1903);
const harbor = item("메리켄 파크", 34.6826, 135.1887);
const hotel = item("호텔", 34.6897, 135.1964, { category: "stay" });
const day = [shrine, lunch, kitano, harbor, hotel];
const at = (i: TripItem, northMeters = 0) => ({
  lat: (i.placeLat as number) + northMeters / 111_000,
  lng: i.placeLng as number,
});
/** 이 일정들을 방문함으로 표시한 목록 */
const visited = (list: TripItem[], ...done: TripItem[]) =>
  list.map((i) =>
    done.some((d) => d.id === i.id) ? { ...i, visitedAt: "2027-03-01T03:00:00.000Z" } : i,
  );
const titles = (r: ReturnType<typeof pickNowNext>) => ({
  current: r.current?.title ?? null,
  next: r.next?.title ?? null,
  leftFrom: r.leftFrom?.title ?? null,
  reached: day.find((i) => i.id === r.reachedId)?.title ?? null,
  toVisit: r.toVisit?.title ?? null,
});

describe("현재 위치로 진행 중·다음 일정 고르기", () => {
  test("거리 계산", () => {
    expect(distanceMeters({ lat: 34.69, lng: 135.19 }, { lat: 34.691, lng: 135.19 })).toBeCloseTo(
      111,
      0,
    );
  });

  test("장소 근처(300m 안)면 그 일정이 진행 중, 목록의 다음이 다음 일정 (좌표 없는 일정도 다음으로)", () => {
    expect(titles(pickNowNext(day, at(shrine, 100)))).toEqual({
      current: "이쿠타 신사",
      next: "점심 (직접 입력)",
      leftFrom: null,
      reached: "이쿠타 신사",
      toVisit: "이쿠타 신사",
    });
    expect(NEAR_METERS).toBe(300);
    expect(titles(pickNowNext(day, at(shrine, -400))).current).toBeNull();
  });

  test("이동 중이면 진행 중은 없고, 마지막으로 들른 곳 다음이 다음 일정", () => {
    expect(titles(pickNowNext(visited(day, shrine), at(shrine, 1000)))).toEqual({
      current: null,
      next: "점심 (직접 입력)",
      leftFrom: "이쿠타 신사",
      reached: "이쿠타 신사",
      toVisit: null,
    });
    // 아직 아무 데도 안 들렀으면 첫 일정
    expect(titles(pickNowNext(day, { lat: 35, lng: 135 }))).toEqual({
      current: null,
      next: "이쿠타 신사",
      leftFrom: null,
      reached: null,
      toVisit: null,
    });
  });

  test("지나온 일정으로 되돌아가지 않는다", () => {
    // 기타노이진칸까지 들렀는데 이쿠타 신사 바로 옆을 지나가는 중
    const r = pickNowNext(visited(day, shrine, kitano), at(shrine, 50));
    expect(titles(r)).toEqual({
      current: null,
      next: "메리켄 파크",
      leftFrom: "기타노이진칸",
      reached: "기타노이진칸",
      toVisit: null,
    });
    // 들른 곳에 그대로 있으면 계속 진행 중 (이미 체크돼 있으니 다시 체크하지 않는다)
    expect(titles(pickNowNext(visited(day, shrine, kitano), at(kitano)))).toMatchObject({
      current: "기타노이진칸",
      toVisit: null,
    });
  });

  test("아침에 숙소 근처면 숙소가 진행 중, 첫 일정이 다음 (하루를 건너뛰지 않는다)", () => {
    expect(titles(pickNowNext(day, at(hotel)))).toEqual({
      current: "호텔",
      next: "이쿠타 신사",
      leftFrom: null,
      reached: null,
      toVisit: null,
    });
    // 오늘 목록에 없는 어젯밤 숙소
    const lastNight = item("어젯밤 호텔", 34.67, 135.5, { category: "stay" });
    expect(titles(pickNowNext(day, at(lastNight), lastNight))).toMatchObject({
      current: "어젯밤 호텔",
      next: "이쿠타 신사",
    });
  });

  test("하루를 마치고 숙소에 오면 숙소가 진행 중, 다음 일정 없음", () => {
    expect(titles(pickNowNext(visited(day, harbor), at(hotel)))).toEqual({
      current: "호텔",
      next: null,
      leftFrom: null,
      reached: "호텔",
      toVisit: "호텔",
    });
  });

  test("하루를 다 돌았는지: 마지막 장소를 떠났거나 숙소에 있을 때만", () => {
    const noHotel = [shrine, kitano, harbor];
    // 마지막 장소에 아직 있으면 진행 중
    expect(isDayDone(pickNowNext(visited(noHotel, kitano), at(harbor)))).toBe(false);
    // 마지막 장소를 떠나 이동 중
    expect(isDayDone(pickNowNext(visited(noHotel, harbor), at(harbor, -2000)))).toBe(true);
    // 숙소가 마지막 일정이고 숙소에 도착
    expect(isDayDone(pickNowNext(visited(day, harbor, hotel), at(hotel)))).toBe(true);
    // 메리켄 파크를 떠났지만 숙소(마지막 일정)가 남았다
    expect(isDayDone(pickNowNext(visited(day, harbor), at(harbor, -2000)))).toBe(false);
    // 아침에 숙소: 아직 시작 전
    expect(isDayDone(pickNowNext(day, at(hotel)))).toBe(false);
  });

  test("방문함이 중간에 빠져 있어도 마지막으로 체크된 일정 기준 (가족이 손으로 체크한 것도)", () => {
    // 점심은 좌표가 없어 자동 체크가 안 된다: 기타노이진칸이 체크됐으면 그 다음부터
    expect(titles(pickNowNext(visited(day, shrine, kitano), { lat: 35, lng: 135 })).next).toBe(
      "메리켄 파크",
    );
    // 손으로 체크를 해제하면 다시 앞 일정부터 본다
    expect(titles(pickNowNext(visited(day, shrine), { lat: 35, lng: 135 })).next).toBe(
      "점심 (직접 입력)",
    );
  });
});
