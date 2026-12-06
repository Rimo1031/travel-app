import { dayBookends, type Stay, stayForNight, type TripItem } from "@travel/shared";
import { describe, expect, test } from "vitest";

let seq = 0;
function item(date: string, title: string, over: Partial<TripItem> = {}): TripItem {
  seq += 1;
  return {
    id: `00000000-0000-4000-8000-${String(seq).padStart(12, "0")}`,
    tripId: "trip123456",
    date,
    position: seq,
    title,
    category: "sight",
    placeName: title,
    address: null,
    placeLat: 34.69,
    placeLng: 135.19,
    mapUrl: null,
    placeId: null,
    placeDescription: null,
    memo: null,
    visitedAt: null,
    updatedAt: "2027-01-01T00:00:00.000Z",
    ...over,
  };
}
const stayItem = (date: string, title: string) => item(date, title, { category: "stay" });
const stay = (name: string, over: Partial<Stay> = {}): Stay => ({
  id: "00000000-0000-4000-8000-0000000000aa",
  tripId: "trip123456",
  name,
  alias: null,
  address: null,
  lat: 34.7,
  lng: 135.2,
  mapUrl: `https://www.google.com/maps/search/?api=1&query=x&query_place_id=ChIJ-${name}`,
  checkIn: null,
  checkOut: null,
  createdAt: "2027-01-01T00:00:00.000Z",
  ...over,
});

const trip = { startDate: "2027-03-01", endDate: "2027-03-03" };
const shape = (b: ReturnType<typeof dayBookends>) => ({
  depart: b.depart ? (b.depart.place?.title ?? "미정") : null,
  return: b.return ? (b.return.place?.title ?? "미정") : null,
});

describe("하루 앞뒤의 기본 숙소 줄", () => {
  const d1 = [item("2027-03-01", "공항"), stayItem("2027-03-01", "오사카 호텔")];
  const d2 = [item("2027-03-02", "오사카성"), item("2027-03-02", "도톤보리")];
  const d3 = [item("2027-03-03", "기념품"), item("2027-03-03", "공항")];
  const all = [...d1, ...d2, ...d3];
  const on = (date: string, dayItems: TripItem[], stays: Stay[] = []) =>
    shape(dayBookends({ ...trip, date, dayItems, allItems: all, stays }));

  test("첫날은 돌아가기만, 중간 날은 둘 다, 마지막 날은 출발만", () => {
    expect(on("2027-03-02", d2)).toEqual({ depart: "오사카 호텔", return: "오사카 호텔" });
    expect(on("2027-03-03", d3)).toEqual({ depart: "오사카 호텔", return: null });
    // 첫날은 마지막 일정이 이미 숙소라 돌아가기도 붙이지 않는다
    expect(on("2027-03-01", d1)).toEqual({ depart: null, return: null });
    const d1NoHotel = [item("2027-03-01", "공항")];
    expect(on("2027-03-01", d1NoHotel)).toEqual({ depart: null, return: "오사카 호텔" });
  });

  test("그날 첫·마지막 일정이 이미 숙소면 그 쪽은 붙이지 않는다. 일정이 없는 날도 붙이지 않는다", () => {
    const withHotel = [
      stayItem("2027-03-02", "오사카 호텔"),
      ...d2,
      stayItem("2027-03-02", "고베 호텔"),
    ];
    expect(on("2027-03-02", withHotel)).toEqual({ depart: null, return: null });
    expect(on("2027-03-02", [])).toEqual({ depart: null, return: null });
  });

  test("그 밤의 숙소: 그날·그 전의 가장 가까운 숙소 일정", () => {
    const moved = [...all, stayItem("2027-03-02", "고베 호텔")];
    expect(stayForNight("2027-03-01", moved, [])?.title).toBe("오사카 호텔");
    expect(stayForNight("2027-03-02", moved, [])?.title).toBe("고베 호텔");
    expect(stayForNight("2027-03-03", moved, [])?.title).toBe("고베 호텔");
  });

  test("앞에 숙소 일정이 없으면 여행의 첫 숙소 일정, 그것도 없으면 저장한 숙소가 하나일 때 그 숙소", () => {
    const later = [item("2027-03-01", "공항"), stayItem("2027-03-02", "고베 호텔")];
    expect(stayForNight("2027-03-01", later, [])?.title).toBe("고베 호텔");

    const none = [item("2027-03-01", "공항")];
    const only = stayForNight("2027-03-01", none, [stay("hotel", { alias: "우리 숙소" })]);
    expect(only).toMatchObject({ title: "우리 숙소", placeName: "hotel", placeId: "ChIJ-hotel" });
    expect(stayForNight("2027-03-01", none, [stay("a"), stay("b")])).toBeNull();
    expect(
      on(
        "2027-03-02",
        d2.map((i) => i),
      ),
    ).toMatchObject({ depart: "오사카 호텔" });
  });

  test("숙소를 모르면 줄은 붙이되 장소는 미정", () => {
    const noStay = [item("2027-03-02", "오사카성")];
    expect(
      shape(
        dayBookends({ ...trip, date: "2027-03-02", dayItems: noStay, allItems: noStay, stays: [] }),
      ),
    ).toEqual({ depart: "미정", return: "미정" });
  });

  test("묵는 기간이 정해진 숙소가 먼저: 체크인 날 밤부터 체크아웃 전날 밤까지", () => {
    const osaka = stay("osaka", { checkIn: "2027-03-01", checkOut: "2027-03-02" });
    const kobe = stay("kobe", { checkIn: "2027-03-02", checkOut: "2027-03-03" });
    const stays = [osaka, kobe];
    // 숙소 일정(오사카 호텔)이 있어도 기간이 정해진 숙소를 쓴다
    expect(stayForNight("2027-03-01", all, stays)?.placeName).toBe("osaka");
    expect(stayForNight("2027-03-02", all, stays)?.placeName).toBe("kobe");
    // 기간 밖의 밤은 기존 규칙 (숙소 일정)
    expect(stayForNight("2027-03-03", all, stays)?.title).toBe("오사카 호텔");
    // 중간 날: 전날 밤 숙소에서 출발해 그날 밤 숙소로 돌아간다
    expect(on("2027-03-02", d2, stays)).toEqual({ depart: "osaka", return: "kobe" });
  });

  test("장소 정보가 없는 숙소 일정(이름만)은 건너뛴다", () => {
    const vague = [
      stayItem("2027-03-01", "오사카 호텔"),
      item("2027-03-02", "숙소 쉬기", {
        category: "stay",
        placeName: null,
        placeLat: null,
        placeLng: null,
      }),
    ];
    expect(stayForNight("2027-03-02", vague, [])?.title).toBe("오사카 호텔");
  });
});
