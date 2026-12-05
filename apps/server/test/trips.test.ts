import type { TripInput } from "@travel/shared";
import { afterAll, beforeEach, describe, expect, test } from "vitest";
import { type FamilyScope, loadScope } from "../src/auth/index.ts";
import { disconnectDb, prisma } from "../src/db/index.ts";
import {
  createItem,
  createTrip,
  deleteItem,
  deleteTrip,
  getTrip,
  listItems,
  listTrips,
  moveItem,
  TripsRuleError,
  updateItem,
  updateTrip,
} from "../src/trips/index.ts";

beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE TABLE "family" CASCADE`;
});

afterAll(async () => {
  await disconnectDb();
});

async function makeScope(name: string): Promise<FamilyScope> {
  const family = await prisma.family.create({ data: { name } });
  const user = await prisma.appUser.create({
    data: {
      familyId: family.id,
      cognitoSub: `sub-${name}`,
      email: `${name}@example.com`,
      displayName: name,
    },
  });
  const scope = await loadScope(user.id);
  if (!scope) throw new Error("scope not loaded");
  return scope;
}

const jeju: TripInput = {
  name: "제주 가족여행",
  startDate: "2027-03-01",
  endDate: "2027-03-04",
  destinationName: "제주",
  destinationLat: 33.4996,
  destinationLng: 126.5312,
  timeZone: "Asia/Seoul",
};

async function titles(scope: FamilyScope, tripId: string, date?: string) {
  return (await listItems(scope, tripId, date))?.map((i) => `${i.date}#${i.position} ${i.title}`);
}

describe("loadScope", () => {
  test("없는 사용자면 null", async () => {
    expect(await loadScope("00000000-0000-4000-8000-000000000000")).toBeNull();
  });
});

describe("여행", () => {
  test("만들고 조회하면 날짜·좌표·시간대가 그대로 돌아온다", async () => {
    const scope = await makeScope("kim");
    const trip = await createTrip(scope, jeju);
    expect(trip).toMatchObject({
      name: "제주 가족여행",
      startDate: "2027-03-01",
      endDate: "2027-03-04",
      destinationLat: 33.4996,
      timeZone: "Asia/Seoul",
    });
    expect(await getTrip(scope, trip.id)).toEqual(trip);
    expect(await listTrips(scope)).toEqual([trip]);
  });

  test("기간을 줄이면 범위 밖 날짜의 일정만 지워진다", async () => {
    const scope = await makeScope("kim");
    const trip = await createTrip(scope, jeju);
    for (const date of ["2027-03-01", "2027-03-02", "2027-03-03", "2027-03-04"]) {
      await createItem(scope, trip.id, { date, title: `일정 ${date}` });
    }

    const result = await updateTrip(scope, trip.id, {
      ...jeju,
      startDate: "2027-03-02",
      endDate: "2027-03-03",
    });

    expect(result?.removedItemCount).toBe(2);
    expect(result?.trip).toMatchObject({ startDate: "2027-03-02", endDate: "2027-03-03" });
    expect(await titles(scope, trip.id)).toEqual([
      "2027-03-02#0 일정 2027-03-02",
      "2027-03-03#0 일정 2027-03-03",
    ]);
  });

  test("여행을 지우면 일정도 지워진다", async () => {
    const scope = await makeScope("kim");
    const trip = await createTrip(scope, jeju);
    await createItem(scope, trip.id, { date: "2027-03-01", title: "공항 도착" });
    expect(await deleteTrip(scope, trip.id)).toBe(true);
    expect(await getTrip(scope, trip.id)).toBeNull();
    expect(await prisma.tripItem.count()).toBe(0);
  });
});

describe("일정 항목", () => {
  test("같은 날짜에 추가하면 맨 뒤에 붙는다", async () => {
    const scope = await makeScope("kim");
    const trip = await createTrip(scope, jeju);
    await createItem(scope, trip.id, { date: "2027-03-02", title: "아침" });
    await createItem(scope, trip.id, { date: "2027-03-01", title: "공항 도착" });
    await createItem(scope, trip.id, { date: "2027-03-02", title: "한림공원", category: "sight" });

    expect(await titles(scope, trip.id)).toEqual([
      "2027-03-01#0 공항 도착",
      "2027-03-02#0 아침",
      "2027-03-02#1 한림공원",
    ]);
    expect(await titles(scope, trip.id, "2027-03-02")).toHaveLength(2);
  });

  test("여행 기간 밖의 날짜로는 추가할 수 없다", async () => {
    const scope = await makeScope("kim");
    const trip = await createTrip(scope, jeju);
    await expect(createItem(scope, trip.id, { date: "2027-03-05", title: "x" })).rejects.toThrow(
      TripsRuleError,
    );
  });

  test("일부만 고치면 나머지는 그대로, null은 지운다", async () => {
    const scope = await makeScope("kim");
    const trip = await createTrip(scope, jeju);
    const item = await createItem(scope, trip.id, {
      date: "2027-03-02",
      title: "한림공원",
      memo: "입장권 현장 구매",
      placeName: "한림공원",
    });
    const updated = await updateItem(scope, item?.id ?? "", { title: "한림공원 산책", memo: null });
    expect(updated).toMatchObject({ title: "한림공원 산책", memo: null, placeName: "한림공원" });
  });

  test("같은 날 안에서 순서를 바꾼다", async () => {
    const scope = await makeScope("kim");
    const trip = await createTrip(scope, jeju);
    const a = await createItem(scope, trip.id, { date: "2027-03-02", title: "A" });
    await createItem(scope, trip.id, { date: "2027-03-02", title: "B" });
    await createItem(scope, trip.id, { date: "2027-03-02", title: "C" });

    await moveItem(scope, a?.id ?? "", { date: "2027-03-02", index: 2 });
    expect(await titles(scope, trip.id)).toEqual([
      "2027-03-02#0 B",
      "2027-03-02#1 C",
      "2027-03-02#2 A",
    ]);
  });

  test("다른 날로 옮기면 양쪽 날짜의 순서를 다시 매긴다", async () => {
    const scope = await makeScope("kim");
    const trip = await createTrip(scope, jeju);
    await createItem(scope, trip.id, { date: "2027-03-01", title: "A" });
    const b = await createItem(scope, trip.id, { date: "2027-03-01", title: "B" });
    await createItem(scope, trip.id, { date: "2027-03-01", title: "C" });
    await createItem(scope, trip.id, { date: "2027-03-02", title: "X" });

    const day = await moveItem(scope, b?.id ?? "", { date: "2027-03-02", index: 0 });
    expect(day?.map((i) => i.title)).toEqual(["B", "X"]);
    expect(await titles(scope, trip.id)).toEqual([
      "2027-03-01#0 A",
      "2027-03-01#1 C",
      "2027-03-02#0 B",
      "2027-03-02#1 X",
    ]);
  });

  test("index가 개수보다 크면 맨 뒤로, 기간 밖 날짜로는 못 옮긴다", async () => {
    const scope = await makeScope("kim");
    const trip = await createTrip(scope, jeju);
    const a = await createItem(scope, trip.id, { date: "2027-03-01", title: "A" });
    await createItem(scope, trip.id, { date: "2027-03-01", title: "B" });

    await moveItem(scope, a?.id ?? "", { date: "2027-03-01", index: 99 });
    expect(await titles(scope, trip.id)).toEqual(["2027-03-01#0 B", "2027-03-01#1 A"]);
    await expect(moveItem(scope, a?.id ?? "", { date: "2027-02-28", index: 0 })).rejects.toThrow(
      TripsRuleError,
    );
  });
});

describe("다른 가족의 데이터는 보이지도, 바뀌지도 않는다", () => {
  test("여행·일정에 대한 모든 함수가 '없음'으로 답하고 원본은 그대로다", async () => {
    const kim = await makeScope("kim");
    const lee = await makeScope("lee");
    const trip = await createTrip(kim, jeju);
    const item = await createItem(kim, trip.id, { date: "2027-03-01", title: "공항 도착" });
    const itemId = item?.id ?? "";

    expect(await listTrips(lee)).toEqual([]);
    expect(await getTrip(lee, trip.id)).toBeNull();
    expect(await updateTrip(lee, trip.id, { ...jeju, name: "탈취" })).toBeNull();
    expect(await deleteTrip(lee, trip.id)).toBe(false);
    expect(await listItems(lee, trip.id)).toBeNull();
    expect(await createItem(lee, trip.id, { date: "2027-03-01", title: "끼워 넣기" })).toBeNull();
    expect(await updateItem(lee, itemId, { title: "탈취" })).toBeNull();
    expect(await moveItem(lee, itemId, { date: "2027-03-02", index: 0 })).toBeNull();
    expect(await deleteItem(lee, itemId)).toBe(false);

    expect(await getTrip(kim, trip.id)).toMatchObject({ name: "제주 가족여행" });
    expect(await titles(kim, trip.id)).toEqual(["2027-03-01#0 공항 도착"]);
  });
});
