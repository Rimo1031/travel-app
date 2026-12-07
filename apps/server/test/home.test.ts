import type { TripInput } from "@travel/shared";
import { afterAll, beforeEach, describe, expect, test } from "vitest";
import { type FamilyScope, loadScope } from "../src/auth/index.ts";
import { disconnectDb, prisma } from "../src/db/index.ts";
import {
  createItem,
  createPackingItem,
  createTrip,
  getHome,
  setPackingChecked,
} from "../src/trips/index.ts";

beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE TABLE "family" CASCADE`;
});

afterAll(async () => {
  await disconnectDb();
});

async function makeScope(): Promise<FamilyScope> {
  const family = await prisma.family.create({ data: { name: "김씨네" } });
  const user = await prisma.appUser.create({
    data: { familyId: family.id, googleSub: "sub", email: "a@example.com", displayName: "엄마" },
  });
  const scope = await loadScope(user.id);
  if (!scope) throw new Error("no scope");
  return scope;
}

const jeju: TripInput = {
  name: "제주 가족여행",
  startDate: "2027-03-01",
  endDate: "2027-03-04",
  destinationName: "제주",
  timeZone: "Asia/Seoul",
};

/** 한국 시각으로 만든 순간 */
const kst = (iso: string) => new Date(`${iso}+09:00`);

async function seedJeju(scope: FamilyScope) {
  const trip = await createTrip(scope, jeju);
  const add = (date: string, title: string, category?: "stay" | "sight" | "meal") =>
    createItem(scope, trip.id, { date, title, category });
  await add("2027-03-01", "공항 도착");
  await add("2027-03-01", "애월 해안 펜션", "stay");
  await add("2027-03-02", "한림공원", "sight");
  await add("2027-03-02", "협재 카페", "meal");
  await add("2027-03-03", "우도", "sight");
  return trip;
}

const titles = (day: { items: { title: string }[] }) => day.items.map((i) => i.title);

test("여행이 없으면 none", async () => {
  const scope = await makeScope();
  expect(await getHome(scope, kst("2027-03-02T12:00:00"))).toEqual({ state: "none" });
});

describe("여행 전", () => {
  test("D-day, 박 수, 일정 없는 날 수", async () => {
    const scope = await makeScope();
    await seedJeju(scope);
    const home = await getHome(scope, kst("2027-02-22T10:00:00"));
    expect(home).toMatchObject({ state: "upcoming", dDay: 7, nights: 3, emptyDays: 1 });
    expect(home.state === "upcoming" && home.firstDayPreview).toBeNull();
  });

  test("여행 준비 경비: 날짜 없는 경비만 원화 합계·건수", async () => {
    const scope = await makeScope();
    await seedJeju(scope);
    const trip = await prisma.trip.findFirstOrThrow({ where: { familyId: scope.familyId } });
    const before = await getHome(scope, kst("2027-02-22T10:00:00"));
    expect(before.state === "upcoming" && before.prepSpent).toEqual({ krw: 0, count: 0 });

    const base = { tripId: trip.id, currency: "KRW", fxRate: 1, payment: "card" as const };
    await prisma.expense.createMany({
      data: [
        { ...base, date: null, title: "항공권", amount: 320000, krwAmount: 320000 },
        { ...base, date: null, title: "여행자 보험", amount: 18000, krwAmount: 18000 },
        { ...base, date: new Date("2027-03-01"), title: "점심", amount: 12000, krwAmount: 12000 },
      ],
    });
    const home = await getHome(scope, kst("2027-02-22T10:00:00"));
    expect(home.state === "upcoming" && home.prepSpent).toEqual({ krw: 338000, count: 2 });
  });

  test("준비물: 출발 전이면 늘 내 체크 안 한 항목 수 (수량은 세지 않는다)", async () => {
    const scope = await makeScope();
    const trip = await seedJeju(scope);
    const empty = await getHome(scope, kst("2027-01-01T10:00:00")); // 출발 한참 전
    expect(empty.state === "upcoming" && empty.packing).toEqual({ remaining: 0, total: 0 });

    const passport = await createPackingItem(scope, trip.id, { title: "여권" });
    await createPackingItem(scope, trip.id, { title: "양말", quantity: 4 });
    if (!passport) throw new Error("no item");
    await setPackingChecked(scope, passport.id, true);
    const home = await getHome(scope, kst("2027-02-22T10:00:00"));
    expect(home.state === "upcoming" && home.packing).toEqual({ remaining: 1, total: 2 });

    // 내 준비물만 센다: 같은 가족의 다른 사람 준비물은 빼고
    const dad = await prisma.appUser.create({
      data: {
        familyId: scope.familyId,
        googleSub: "sub2",
        email: "b@example.com",
        displayName: "아빠",
      },
    });
    const dadScope = await loadScope(dad.id);
    if (!dadScope) throw new Error("no scope");
    await createPackingItem(dadScope, trip.id, { title: "면도기" });
    const again = await getHome(scope, kst("2027-02-22T10:00:00"));
    expect(again.state === "upcoming" && again.packing).toEqual({ remaining: 1, total: 2 });
    const dads = await getHome(dadScope, kst("2027-02-22T10:00:00"));
    expect(dads.state === "upcoming" && dads.packing).toEqual({ remaining: 1, total: 1 });
  });

  test("출발 전날 20시 이후에는 첫날 미리보기", async () => {
    const scope = await makeScope();
    await seedJeju(scope);
    const before = await getHome(scope, kst("2027-02-28T19:59:00"));
    const after = await getHome(scope, kst("2027-02-28T20:00:00"));
    expect(before.state === "upcoming" && before.firstDayPreview).toBeNull();
    if (after.state !== "upcoming" || !after.firstDayPreview) throw new Error("no preview");
    expect(after.firstDayPreview.dayIndex).toBe(1);
    expect(titles(after.firstDayPreview)).toEqual(["공항 도착", "애월 해안 펜션"]);
  });
});

describe("여행 중: 현지 시각으로 맨 위가 바뀐다", () => {
  test.each([
    ["07:59", "today_preview", 2, ["한림공원", "협재 카페"]],
    ["08:00", "today", 2, ["한림공원", "협재 카페"]],
    ["19:59", "today", 2, ["한림공원", "협재 카페"]],
    ["20:00", "tomorrow_preview", 3, ["우도"]],
  ] as const)("2일차 %s → %s", async (time, focus, dayIndex, expected) => {
    const scope = await makeScope();
    await seedJeju(scope);
    const home = await getHome(scope, kst(`2027-03-02T${time}:00`));
    if (home.state !== "in_trip") throw new Error(home.state);
    expect(home.focus).toBe(focus);
    // 화면이 시각과 위치로 고르도록 오늘·내일을 둘 다 준다
    const shown = focus === "tomorrow_preview" ? home.tomorrow : home.today;
    expect(shown?.dayIndex).toBe(dayIndex);
    expect(titles(shown ?? { items: [] })).toEqual(expected);
    expect(home.today.dayIndex).toBe(2);
    expect(home.tomorrow?.dayIndex).toBe(3);
    expect(home).toMatchObject({ dayCount: 4, clock: { time, diffMinutes: 0 } });
  });

  test("마지막 날에만 돌아갈 짐: 할 일은 빼고 돌아올 때 체크 안 한 수", async () => {
    const scope = await makeScope();
    const trip = await seedJeju(scope);
    const none = await getHome(scope, kst("2027-03-04T09:00:00"));
    expect(none.state === "in_trip" && none.packingReturn).toBeNull(); // 준비물이 없으면 null

    await createPackingItem(scope, trip.id, { title: "항공권 예약", category: "todo" });
    const charger = await createPackingItem(scope, trip.id, {
      title: "충전기",
      category: "electronics",
    });
    await createPackingItem(scope, trip.id, { title: "우산" }); // 기타(null)도 센다
    if (!charger) throw new Error("no item");
    await setPackingChecked(scope, charger.id, true, "return");

    const before = await getHome(scope, kst("2027-03-03T09:00:00"));
    expect(before.state === "in_trip" && before.packingReturn).toBeNull();
    const last = await getHome(scope, kst("2027-03-04T09:00:00"));
    expect(last.state === "in_trip" && last.packingReturn).toEqual({ remaining: 1, total: 2 });
  });

  test("마지막 날 20시 이후에는 오늘 일정 그대로, 내일은 없다", async () => {
    const scope = await makeScope();
    await seedJeju(scope);
    const home = await getHome(scope, kst("2027-03-04T21:00:00"));
    expect(home).toMatchObject({
      state: "in_trip",
      focus: "today",
      today: { dayIndex: 4 },
      tomorrow: null,
    });
  });

  test("오늘 쓴 돈: 여행지 날짜 기준 원화 합계와 건수", async () => {
    const scope = await makeScope();
    await seedJeju(scope);
    const trip = await prisma.trip.findFirstOrThrow({ where: { familyId: scope.familyId } });
    const base = {
      tripId: trip.id,
      currency: "KRW",
      fxRate: 1,
      title: "x",
      payment: "cash" as const,
    };
    await prisma.expense.createMany({
      data: [
        { ...base, date: new Date("2027-03-02"), amount: 12000, krwAmount: 12000 },
        { ...base, date: new Date("2027-03-02"), amount: 3000, krwAmount: 3000 },
        { ...base, date: new Date("2027-03-01"), amount: 50000, krwAmount: 50000 },
      ],
    });
    const home = await getHome(scope, kst("2027-03-02T12:00:00"));
    expect(home.state === "in_trip" && home.spentToday).toEqual({ krw: 15000, count: 2 });
  });

  test("오늘 숙소가 없으면 그 전 가장 가까운 숙소", async () => {
    const scope = await makeScope();
    await seedJeju(scope);
    const home = await getHome(scope, kst("2027-03-02T12:00:00"));
    expect(home.state === "in_trip" && home.stay?.title).toBe("애월 해안 펜션");
  });
});

describe("해외 여행", () => {
  test("파리: 오늘·시간대·시차를 현지 기준으로", async () => {
    const scope = await makeScope();
    await createTrip(scope, {
      ...jeju,
      name: "파리",
      destinationName: "파리",
      timeZone: "Europe/Paris",
    });
    // 한국 3월 2일 06:00 = 파리 3월 1일 22:00 (CET, 한국보다 8시간 늦음) → 1일차 밤
    const home = await getHome(scope, kst("2027-03-02T06:00:00"));
    expect(home).toMatchObject({
      state: "in_trip",
      focus: "tomorrow_preview",
      today: { dayIndex: 1 },
      tomorrow: { dayIndex: 2 },
      clock: { time: "22:00", diffMinutes: -480 },
    });
  });

  test("한국은 이미 여행 첫날이어도 현지가 아직 전날이면 여행 전", async () => {
    const scope = await makeScope();
    await createTrip(scope, {
      ...jeju,
      name: "파리",
      destinationName: "파리",
      timeZone: "Europe/Paris",
    });
    const home = await getHome(scope, kst("2027-03-01T05:00:00")); // 파리 2월 28일 21:00
    expect(home).toMatchObject({ state: "upcoming", dDay: 1, clock: { time: "21:00" } });
  });
});
