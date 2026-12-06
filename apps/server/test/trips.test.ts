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
  setItemVisited,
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
      googleSub: `sub-${name}`,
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
    expect(await listTrips(scope)).toEqual([{ ...trip, itemCount: 0 }]);
    await createItem(scope, trip.id, { date: "2027-03-01", title: "공항 도착" });
    expect((await listTrips(scope))[0]?.itemCount).toBe(1);
  });

  test("끝나는 날만 당기면 뒤 일차의 일정만 지워진다", async () => {
    const scope = await makeScope("kim");
    const trip = await createTrip(scope, jeju);
    for (const date of ["2027-03-01", "2027-03-02", "2027-03-03", "2027-03-04"]) {
      await createItem(scope, trip.id, { date, title: `일정 ${date}` });
    }
    const result = await updateTrip(scope, trip.id, { ...jeju, endDate: "2027-03-02" });
    expect(result?.removedItemCount).toBe(2);
    expect(await titles(scope, trip.id)).toEqual([
      "2027-03-01#0 일정 2027-03-01",
      "2027-03-02#0 일정 2027-03-02",
    ]);
  });

  test("시작일을 옮기면 일정이 n일차를 따라 옮겨지고, 짧아진 만큼 뒤 일차만 지워진다", async () => {
    const scope = await makeScope("kim");
    const trip = await createTrip(scope, jeju);
    for (const [date, title] of [
      ["2027-03-01", "1일차 A"],
      ["2027-03-01", "1일차 B"],
      ["2027-03-02", "2일차"],
      ["2027-03-04", "4일차"],
    ] as const) {
      await createItem(scope, trip.id, { date, title });
    }

    // 한 주 미루고 하루 짧게: 3/1–3/4 → 3/8–3/10
    const result = await updateTrip(scope, trip.id, {
      ...jeju,
      startDate: "2027-03-08",
      endDate: "2027-03-10",
    });
    expect(result?.removedItemCount).toBe(1);
    expect(await titles(scope, trip.id)).toEqual([
      "2027-03-08#0 1일차 A",
      "2027-03-08#1 1일차 B",
      "2027-03-09#0 2일차",
    ]);
  });

  test("시작일을 앞당겨도 n일차는 그대로", async () => {
    const scope = await makeScope("kim");
    const trip = await createTrip(scope, jeju);
    await createItem(scope, trip.id, { date: "2027-03-03", title: "3일차" });
    await updateTrip(scope, trip.id, { ...jeju, startDate: "2027-02-26", endDate: "2027-03-01" });
    expect(await titles(scope, trip.id)).toEqual(["2027-02-28#0 3일차"]);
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

  test("다른 날로 옮기면 방문함을 풀고 연결된 경비도 옮긴다 (같은 날 순서 바꾸기는 그대로)", async () => {
    const scope = await makeScope("kim");
    const trip = await createTrip(scope, jeju);
    const a = await createItem(scope, trip.id, { date: "2027-03-01", title: "A" });
    const b = await createItem(scope, trip.id, { date: "2027-03-01", title: "B" });
    const aId = a?.id ?? "";
    await setItemVisited(scope, aId, true);
    await setItemVisited(scope, b?.id ?? "", true);
    const dayExpense = await prisma.expense.create({
      data: {
        tripId: trip.id,
        tripItemId: aId,
        date: new Date("2027-03-01T00:00:00Z"),
        amount: 1000,
        currency: "KRW",
        krwAmount: 1000,
        fxRate: 1,
        title: "입장료",
        payment: "card",
      },
    });

    // 같은 날 안에서 순서만 바꾸면 그대로
    await moveItem(scope, aId, { date: "2027-03-01", index: 1 });
    expect((await prisma.tripItem.findUnique({ where: { id: aId } }))?.visitedAt).not.toBeNull();

    const day = await moveItem(scope, aId, { date: "2027-03-02", index: 0 });
    expect(day?.[0]).toMatchObject({ title: "A", visitedAt: null });
    const moved = await prisma.expense.findUnique({ where: { id: dayExpense.id } });
    expect(moved?.date?.toISOString().slice(0, 10)).toBe("2027-03-02");
    expect(moved?.updatedById).toBe(scope.userId);
    // 원래 날에 남은 일정의 방문함은 그대로
    expect((await prisma.tripItem.findUnique({ where: { id: b?.id } }))?.visitedAt).not.toBeNull();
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

describe("장소 설명", () => {
  const mapUrl = (id: string) =>
    `https://www.google.com/maps/search/?api=1&query=x&query_place_id=${id}`;

  beforeEach(async () => {
    await prisma.placeDescription.deleteMany();
    await prisma.placeDescription.create({
      data: { placeId: "ChIJ-hallim_1", description: "야자수와 동굴이 있는 정원" },
    });
  });

  test("지도 링크의 장소 ID로 설명을 찾아 붙인다 (없으면 null)", async () => {
    const scope = await makeScope("kim");
    const trip = await createTrip(scope, jeju);
    const a = await createItem(scope, trip.id, {
      date: "2027-03-01",
      title: "한림공원",
      mapUrl: mapUrl("ChIJ-hallim_1"),
    });
    expect(a).toMatchObject({
      placeId: "ChIJ-hallim_1",
      placeDescription: "야자수와 동굴이 있는 정원",
    });
    await createItem(scope, trip.id, { date: "2027-03-01", title: "점심" });
    await createItem(scope, trip.id, {
      date: "2027-03-01",
      title: "협재",
      mapUrl: mapUrl("ChIJ-other"),
    });
    expect((await listItems(scope, trip.id))?.map((i) => [i.placeId, i.placeDescription])).toEqual([
      ["ChIJ-hallim_1", "야자수와 동굴이 있는 정원"],
      [null, null],
      ["ChIJ-other", null],
    ]);
  });

  test("지도 링크를 바꾸거나 지우면 장소 ID도 따라간다", async () => {
    const scope = await makeScope("kim");
    const trip = await createTrip(scope, jeju);
    const item = await createItem(scope, trip.id, { date: "2027-03-01", title: "산책" });
    if (!item) throw new Error("item not created");
    expect(await updateItem(scope, item.id, { mapUrl: mapUrl("ChIJ-hallim_1") })).toMatchObject({
      placeId: "ChIJ-hallim_1",
      placeDescription: "야자수와 동굴이 있는 정원",
    });
    expect(await updateItem(scope, item.id, { title: "한림공원 산책" })).toMatchObject({
      placeId: "ChIJ-hallim_1",
    });
    expect(await updateItem(scope, item.id, { mapUrl: null })).toMatchObject({
      placeId: null,
      placeDescription: null,
    });
  });
});

describe("방문함 체크·해제", () => {
  /** 같은 가족의 다른 사람 */
  async function familyMember(of: FamilyScope, name: string): Promise<FamilyScope> {
    const user = await prisma.appUser.create({
      data: {
        familyId: of.familyId,
        googleSub: `sub-${name}`,
        email: `${name}@example.com`,
        displayName: name,
      },
    });
    const scope = await loadScope(user.id);
    if (!scope) throw new Error("scope not loaded");
    return scope;
  }
  const visitedBy = async (itemId: string) =>
    (await prisma.tripItem.findUniqueOrThrow({ where: { id: itemId } })).visitedById;

  test("체크하면 시각·사람이 남고, 이미 체크된 상태에서 다시 체크하면 아무것도 바뀌지 않는다", async () => {
    const mom = await makeScope("mom");
    const dad = await familyMember(mom, "dad");
    const trip = await createTrip(mom, jeju);
    const item = await createItem(mom, trip.id, { date: "2027-03-01", title: "한림공원" });
    if (!item) throw new Error("item not created");
    expect(item.visitedAt).toBeNull();

    const first = await setItemVisited(mom, item.id, true);
    expect(first?.visitedAt).toEqual(expect.any(String));
    const again = await setItemVisited(dad, item.id, true);
    expect(again?.visitedAt).toBe(first?.visitedAt);
    expect(await visitedBy(item.id)).toBe(mom.userId);
    // 방문 표시는 일정 편집이 아니다
    expect(again?.updatedAt).toBe(item.updatedAt);
  });

  test("해제하면 지워지고, 이미 해제된 상태에서 다시 해제하면 아무것도 바뀌지 않는다", async () => {
    const scope = await makeScope("kim");
    const trip = await createTrip(scope, jeju);
    const item = await createItem(scope, trip.id, { date: "2027-03-01", title: "한림공원" });
    if (!item) throw new Error("item not created");
    expect((await setItemVisited(scope, item.id, false))?.visitedAt).toBeNull();
    await setItemVisited(scope, item.id, true);
    expect((await setItemVisited(scope, item.id, false))?.visitedAt).toBeNull();
    expect((await setItemVisited(scope, item.id, false))?.visitedAt).toBeNull();
    expect(await visitedBy(item.id)).toBeNull();
  });

  test("가족이 동시에 체크해도 한 번 체크한 것과 같다", async () => {
    const mom = await makeScope("mom");
    const others = await Promise.all(["dad", "kid1", "kid2"].map((n) => familyMember(mom, n)));
    const trip = await createTrip(mom, jeju);
    const item = await createItem(mom, trip.id, { date: "2027-03-01", title: "한림공원" });
    if (!item) throw new Error("item not created");

    const results = await Promise.all(
      [mom, ...others, mom, ...others].map((s) => setItemVisited(s, item.id, true)),
    );
    const times = new Set(results.map((r) => r?.visitedAt));
    expect(times.size).toBe(1);
    const [stored] = await prisma.tripItem.findMany({ where: { id: item.id } });
    expect(stored?.visitedAt?.toISOString()).toBe([...times][0]);
    expect([mom, ...others].map((s) => s.userId)).toContain(stored?.visitedById);

    // 동시에 해제도
    const cleared = await Promise.all(
      [mom, ...others].map((s) => setItemVisited(s, item.id, false)),
    );
    expect(cleared.every((r) => r?.visitedAt === null)).toBe(true);
  });

  test("해제하면 그날 뒷순서 일정의 방문함도 함께 해제된다 (앞 일정·다른 날은 그대로)", async () => {
    const scope = await makeScope("kim");
    const trip = await createTrip(scope, jeju);
    const add = async (date: string, title: string) => {
      const i = await createItem(scope, trip.id, { date, title });
      if (!i) throw new Error("item not created");
      return i;
    };
    const [a, b, c, d] = [
      await add("2027-03-01", "a"),
      await add("2027-03-01", "b"),
      await add("2027-03-01", "c"),
      await add("2027-03-01", "d"),
    ];
    const other = await add("2027-03-02", "다음 날");
    // 중간(c)만 빠진 상태: 체크 API로는 앞 일정이 함께 체크돼 만들 수 없어 DB에 바로 넣는다
    // (이 규칙 전에 체크됐거나 가족이 동시에 고친 경우에 생길 수 있다)
    await prisma.tripItem.updateMany({
      where: { id: { in: [a.id, b.id, d.id, other.id] } },
      data: { visitedAt: new Date() },
    });
    const dBefore = await prisma.tripItem.findUniqueOrThrow({ where: { id: d.id } });

    const visitedTitles = async () =>
      (await listItems(scope, trip.id))?.filter((i) => i.visitedAt !== null).map((i) => i.title);
    expect(await visitedTitles()).toEqual(["a", "b", "d", "다음 날"]);

    const result = await setItemVisited(scope, b.id, false);
    expect(result).toMatchObject({ title: "b", visitedAt: null });
    expect(await visitedTitles()).toEqual(["a", "다음 날"]);
    // 방문 표시는 편집이 아니다: 뒤 일정의 updatedAt도 그대로
    const dNow = await prisma.tripItem.findUniqueOrThrow({ where: { id: d.id } });
    expect(dNow.updatedAt).toEqual(dBefore.updatedAt);

    // 다시 해제해도 같다
    await setItemVisited(scope, b.id, false);
    expect(await visitedTitles()).toEqual(["a", "다음 날"]);

    // 순서를 바꾸면 바뀐 순서로 '뒤'를 본다: d를 맨 앞으로 옮기고 체크한 뒤 a를 해제하면 d는 남는다
    await moveItem(scope, d.id, { date: "2027-03-01", index: 0 });
    await setItemVisited(scope, d.id, true);
    await setItemVisited(scope, c.id, true);
    await setItemVisited(scope, a.id, false);
    expect(await visitedTitles()).toEqual(["d", "다음 날"]);
  });

  test("체크하면 그날 앞순서의 체크 안 된 일정도 함께 체크된다 (뒤 일정·다른 날은 그대로)", async () => {
    const mom = await makeScope("mom");
    const dad = await familyMember(mom, "dad");
    const trip = await createTrip(mom, jeju);
    const items = [];
    for (const t of ["a", "b", "c", "d"]) {
      const i = await createItem(mom, trip.id, { date: "2027-03-01", title: t });
      if (!i) throw new Error("item not created");
      items.push(i);
    }
    const next = await createItem(mom, trip.id, { date: "2027-03-02", title: "다음 날" });
    const [a, b, c] = items as [(typeof items)[0], (typeof items)[0], (typeof items)[0]];

    await setItemVisited(dad, a.id, true);
    const aAt = (await prisma.tripItem.findUniqueOrThrow({ where: { id: a.id } })).visitedAt;
    await setItemVisited(mom, c.id, true);

    const rows = await prisma.tripItem.findMany({
      where: { tripId: trip.id },
      orderBy: [{ date: "asc" }, { position: "asc" }],
    });
    expect(rows.map((r) => [r.title, r.visitedAt !== null])).toEqual([
      ["a", true],
      ["b", true],
      ["c", true],
      ["d", false],
      ["다음 날", false],
    ]);
    // 이미 체크된 a는 처음 체크한 시각·사람 그대로, 새로 체크된 b·c는 같은 시각·사람
    const byTitle = Object.fromEntries(rows.map((r) => [r.title, r]));
    expect(byTitle.a?.visitedAt).toEqual(aAt);
    expect(byTitle.a?.visitedById).toBe(dad.userId);
    expect(byTitle.b?.visitedById).toBe(mom.userId);
    expect(byTitle.b?.visitedAt).toEqual(byTitle.c?.visitedAt);
    // 방문 표시는 편집이 아니다
    expect(byTitle.b?.updatedAt.toISOString()).toBe(b.updatedAt);
    expect(next?.visitedAt).toBeNull();

    // 다시 체크해도 같다
    await setItemVisited(mom, c.id, true);
    expect((await prisma.tripItem.findUniqueOrThrow({ where: { id: c.id } })).visitedAt).toEqual(
      byTitle.c?.visitedAt,
    );
  });

  test("동시에 해제·체크가 겹쳐도 끝 상태가 하나로 정해진다", async () => {
    const scope = await makeScope("kim");
    const trip = await createTrip(scope, jeju);
    const items = [];
    for (const t of ["a", "b", "c"]) {
      const i = await createItem(scope, trip.id, { date: "2027-03-01", title: t });
      if (!i) throw new Error("item not created");
      items.push(i);
    }
    for (const i of items) await setItemVisited(scope, i.id, true);
    const [a, b] = items as [(typeof items)[0], (typeof items)[0]];
    await Promise.all([
      setItemVisited(scope, a.id, false),
      setItemVisited(scope, a.id, false),
      setItemVisited(scope, b.id, false),
    ]);
    const after = (await listItems(scope, trip.id))?.map((i) => i.visitedAt);
    expect(after).toEqual([null, null, null]);
  });

  test("일정 목록에도 방문함이 보인다", async () => {
    const scope = await makeScope("kim");
    const trip = await createTrip(scope, jeju);
    const a = await createItem(scope, trip.id, { date: "2027-03-01", title: "a" });
    await createItem(scope, trip.id, { date: "2027-03-01", title: "b" });
    await setItemVisited(scope, a?.id ?? "", true);
    expect((await listItems(scope, trip.id))?.map((i) => [i.title, i.visitedAt !== null])).toEqual([
      ["a", true],
      ["b", false],
    ]);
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
    expect(await setItemVisited(lee, itemId, true)).toBeNull();
    expect(await deleteItem(lee, itemId)).toBe(false);

    expect(await getTrip(kim, trip.id)).toMatchObject({ name: "제주 가족여행" });
    expect(await titles(kim, trip.id)).toEqual(["2027-03-01#0 공항 도착"]);
    expect((await listItems(kim, trip.id))?.[0]?.visitedAt).toBeNull();
  });
});
