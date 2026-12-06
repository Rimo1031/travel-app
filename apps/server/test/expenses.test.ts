import {
  formatMoney,
  formatRate,
  guessCurrency,
  krwOf,
  minorToText,
  toMinor,
} from "@travel/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { buildApp } from "../src/app.ts";
import { disconnectDb, prisma } from "../src/db/index.ts";
import { createFxClient, type FxClient } from "../src/fx/index.ts";

/* ── 금액 계산 ─────────────────────────────────────────────────── */

describe("금액", () => {
  test("입력 글자 → 최소 단위 정수", () => {
    expect(toMinor("1,200", "JPY")).toBe(1200);
    expect(toMinor("12.5", "USD")).toBe(1250);
    expect(toMinor("12.", "USD")).toBe(1200);
    expect(toMinor("1.5", "JPY")).toBeNull(); // 엔은 소수 없음
    expect(toMinor("1.234", "USD")).toBeNull();
    expect(toMinor("0", "KRW")).toBeNull();
    expect(toMinor("abc", "KRW")).toBeNull();
    expect(minorToText(1250, "USD")).toBe("12.5");
    expect(minorToText(1200, "JPY")).toBe("1200");
  });

  test("원화 환산·표시", () => {
    expect(krwOf(1200, "JPY", 9.123)).toBe(10948);
    expect(krwOf(1250, "USD", 1400)).toBe(17500);
    expect(formatMoney(12000, "KRW")).toBe("12,000원");
    expect(formatMoney(1250, "USD")).toBe("$12.50");
    expect(formatMoney(1200, "JPY")).toBe("¥1,200");
    expect(formatRate("JPY", 9.123)).toBe("1엔 = 9.12원");
  });

  test("시간대로 현지 통화 추정", () => {
    expect(guessCurrency("Asia/Tokyo")).toBe("JPY");
    expect(guessCurrency("Europe/Lisbon")).toBe("EUR");
    expect(guessCurrency("Asia/Seoul")).toBe("KRW");
    expect(guessCurrency("Africa/Cairo")).toBe("KRW");
  });
});

/* ── 자동 환율 클라이언트 ─────────────────────────────────────────── */

describe("환율 클라이언트", () => {
  test("통화 코드만 보내고, 캐시하고, 실패하면 지난 값", async () => {
    const urls: string[] = [];
    let fail = false;
    let t = 0;
    const client = createFxClient({
      now: () => t,
      ttlMs: 1000,
      fetch: (async (url: string) => {
        urls.push(String(url));
        if (fail) return new Response("{}", { status: 500 });
        return Response.json({
          result: "success",
          time_last_update_unix: 1_800_000_000,
          rates: { KRW: 9.1, USD: 0.0066 },
        });
      }) as typeof fetch,
    });
    expect(await client.toKrw("JPY")).toEqual({
      rate: 9.1,
      asOf: new Date(1_800_000_000_000).toISOString(),
    });
    await client.toKrw("JPY");
    expect(urls).toEqual(["https://open.er-api.com/v6/latest/JPY"]);
    t = 5000;
    fail = true;
    expect((await client.toKrw("JPY"))?.rate).toBe(9.1);
    expect(await client.toKrw("USD")).toBeNull();
    expect((await client.toKrw("KRW"))?.rate).toBe(1);
  });
});

/* ── 경비 API ───────────────────────────────────────────────────── */

let marketUp = true;
const fakeFx: FxClient = {
  toKrw: async (c) =>
    c === "KRW"
      ? { rate: 1, asOf: "2026-12-06T00:00:00.000Z" }
      : marketUp
        ? { rate: c === "JPY" ? 9 : 1400, asOf: "2026-12-06T00:00:00.000Z" }
        : null,
};
const resolveUserId = async (req: { headers: Record<string, unknown> }) =>
  (req.headers["x-test-user"] as string | undefined) ?? null;
const app = buildApp({}, { resolveUserId, fx: fakeFx, weather: null, places: null, google: null });

beforeAll(async () => {
  await app.ready();
});
beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE TABLE "family" CASCADE`;
  marketUp = true;
});
afterAll(async () => {
  await app.close();
  await disconnectDb();
});

async function user(name: string) {
  const family = await prisma.family.create({ data: { name } });
  const u = await prisma.appUser.create({
    data: { familyId: family.id, googleSub: name, email: `${name}@example.com`, displayName: name },
  });
  return { h: { "x-test-user": u.id } };
}

const osaka = {
  name: "오사카",
  startDate: "2027-03-01",
  endDate: "2027-03-03",
  destinationName: "오사카",
  timeZone: "Asia/Tokyo",
};
const ramen = { date: "2027-03-01", amount: 1200, currency: "JPY", title: "라멘", payment: "cash" };

async function setup() {
  const kim = await user("kim");
  const trip = (
    await app.inject({ method: "POST", url: "/api/trips", headers: kim.h, payload: osaka })
  ).json();
  const add = (payload: object, h = kim.h) =>
    app.inject({ method: "POST", url: `/api/trips/${trip.id}/expenses`, headers: h, payload });
  const patch = (id: string, payload: object) =>
    app.inject({ method: "PATCH", url: `/api/expenses/${id}`, headers: kim.h, payload });
  return { kim, trip, add, patch };
}

describe("경비 API", () => {
  test("새 여행은 시간대로 현지 통화를 정하고, 수정에서 빠지면 그대로", async () => {
    const { kim, trip } = await setup();
    expect(trip).toMatchObject({ currency: "JPY", fxRate: null });
    const put = await app.inject({
      method: "PUT",
      url: `/api/trips/${trip.id}`,
      headers: kim.h,
      payload: { ...osaka, fxRate: 9.2 },
    });
    expect(put.json().trip).toMatchObject({ currency: "JPY", fxRate: 9.2 });
  });

  test("환율: 원화 1 → 내 환율 → 자동 환율 순, 못 받으면 직접 입력", async () => {
    const { kim, trip, add } = await setup();
    const q = (c: string) =>
      app
        .inject({ url: `/api/trips/${trip.id}/fx?currency=${c}`, headers: kim.h })
        .then((r) => r.json());
    expect(await q("JPY")).toMatchObject({ available: true, rate: 9, source: "market" });
    expect(await q("KRW")).toMatchObject({ rate: 1, source: "fixed" });

    const a = await add(ramen);
    expect(a.statusCode).toBe(201);
    expect(a.json()).toMatchObject({ fxRate: 9, krwAmount: 10800, krwManual: false });

    await app.inject({
      method: "PUT",
      url: `/api/trips/${trip.id}`,
      headers: kim.h,
      payload: { ...osaka, fxRate: 9.5 },
    });
    expect(await q("JPY")).toMatchObject({ rate: 9.5, source: "trip" });
    expect((await add(ramen)).json()).toMatchObject({ fxRate: 9.5, krwAmount: 11400 });
    // 미국 달러는 내 환율이 없어 자동 환율
    expect((await add({ ...ramen, amount: 1250, currency: "USD" })).json()).toMatchObject({
      fxRate: 1400,
      krwAmount: 17500,
    });

    marketUp = false;
    const no = await add({ ...ramen, currency: "USD" });
    expect(no.statusCode).toBe(400);
    expect(no.json()).toMatchObject({ error: "fx_unavailable" });
    expect((await add({ ...ramen, currency: "USD", fxRate: 1380 })).statusCode).toBe(201);
    expect(await q("USD")).toEqual({ available: false, currency: "USD" });
  });

  test("고치기: 금액이 바뀌면 다시 계산, 직접 고친 원화는 그대로, null이면 다시 계산", async () => {
    const { add, patch } = await setup();
    const e = (await add({ ...ramen, payment: "card" })).json();

    expect((await patch(e.id, { amount: 2000 })).json()).toMatchObject({ krwAmount: 18000 });
    expect((await patch(e.id, { krwAmount: 18350 })).json()).toMatchObject({
      krwAmount: 18350,
      krwManual: true,
    });
    expect((await patch(e.id, { amount: 2100, title: "츠케멘" })).json()).toMatchObject({
      amount: 2100,
      title: "츠케멘",
      krwAmount: 18350,
    });
    expect((await patch(e.id, { krwAmount: null })).json()).toMatchObject({
      krwAmount: 18900,
      krwManual: false,
    });
    // 통화를 바꾸면 새 통화 환율로
    expect((await patch(e.id, { currency: "KRW", amount: 15000 })).json()).toMatchObject({
      fxRate: 1,
      krwAmount: 15000,
    });
  });

  test("여행 기간 밖 날짜와 다른 여행의 일정은 안 된다", async () => {
    const { kim, trip, add } = await setup();
    expect((await add({ ...ramen, date: "2027-03-04" })).json()).toMatchObject({
      error: "date_out_of_range",
    });
    const other = (
      await app.inject({ method: "POST", url: "/api/trips", headers: kim.h, payload: osaka })
    ).json();
    const item = (
      await app.inject({
        method: "POST",
        url: `/api/trips/${other.id}/items`,
        headers: kim.h,
        payload: { date: "2027-03-01", title: "x" },
      })
    ).json();
    expect((await add({ ...ramen, tripItemId: item.id })).json()).toMatchObject({
      error: "item_not_in_trip",
    });
    const mine = (
      await app.inject({
        method: "POST",
        url: `/api/trips/${trip.id}/items`,
        headers: kim.h,
        payload: { date: "2027-03-01", title: "도톤보리" },
      })
    ).json();
    const linked = (await add({ ...ramen, tripItemId: mine.id })).json();
    expect(linked.tripItemId).toBe(mine.id);
    // 일정을 지우면 연결만 끊긴다
    await app.inject({ method: "DELETE", url: `/api/items/${mine.id}`, headers: kim.h });
    const list = (
      await app.inject({ url: `/api/trips/${trip.id}/expenses`, headers: kim.h })
    ).json().expenses;
    expect(list).toHaveLength(1);
    expect(list[0].tripItemId).toBeNull();
  });

  test("다른 가족은 경비를 보거나 고칠 수 없다", async () => {
    const { trip, add } = await setup();
    const lee = await user("lee");
    const e = (await add(ramen)).json();
    expect(
      (await app.inject({ url: `/api/trips/${trip.id}/expenses`, headers: lee.h })).statusCode,
    ).toBe(404);
    expect((await add(ramen, lee.h)).statusCode).toBe(404);
    expect(
      (
        await app.inject({
          method: "PATCH",
          url: `/api/expenses/${e.id}`,
          headers: lee.h,
          payload: { title: "x" },
        })
      ).statusCode,
    ).toBe(404);
    expect(
      (await app.inject({ method: "DELETE", url: `/api/expenses/${e.id}`, headers: lee.h }))
        .statusCode,
    ).toBe(404);
    expect(
      (await app.inject({ url: `/api/trips/${trip.id}/fx?currency=JPY`, headers: lee.h }))
        .statusCode,
    ).toBe(404);
  });

  test("여행 수정: 경비도 n일차를 따라 옮기고, 없어지는 일차의 경비는 지운다", async () => {
    const { kim, trip, add } = await setup();
    await add(ramen); // 1일차
    await add({ ...ramen, date: "2027-03-03" }); // 3일차
    const put = await app.inject({
      method: "PUT",
      url: `/api/trips/${trip.id}`,
      headers: kim.h,
      payload: { ...osaka, startDate: "2027-04-01", endDate: "2027-04-02" },
    });
    expect(put.json()).toMatchObject({ removedItemCount: 0, removedExpenseCount: 1 });
    const list = (
      await app.inject({ url: `/api/trips/${trip.id}/expenses`, headers: kim.h })
    ).json().expenses;
    expect(list.map((e: { date: string }) => e.date)).toEqual(["2027-04-01"]);
  });

  test("준비 경비: 날짜 없이 결제일과 함께, 목록 맨 앞, 여행 수정에도 그대로", async () => {
    const { kim, trip, add, patch } = await setup();
    await add(ramen);
    const flight = await add({
      date: null,
      paidOn: "2026-11-02",
      amount: 980000,
      currency: "KRW",
      title: "왕복 항공권",
      category: "flight",
      payment: "card",
    });
    expect(flight.statusCode).toBe(201);
    expect(flight.json()).toMatchObject({ date: null, paidOn: "2026-11-02", krwAmount: 980000 });
    const list = async () =>
      (await app.inject({ url: `/api/trips/${trip.id}/expenses`, headers: kim.h })).json()
        .expenses as Array<{ title: string; date: string | null }>;
    expect((await list()).map((e) => e.title)).toEqual(["왕복 항공권", "라멘"]);

    // 기간이 바뀌고 줄어도 준비 경비는 남는다
    const put = await app.inject({
      method: "PUT",
      url: `/api/trips/${trip.id}`,
      headers: kim.h,
      payload: { ...osaka, startDate: "2027-05-10", endDate: "2027-05-10" },
    });
    expect(put.json()).toMatchObject({ removedExpenseCount: 0 });
    expect((await list()).map((e) => e.date)).toEqual([null, "2027-05-10"]);

    // 여행 중으로 옮기면 결제일이 지워지고, 다시 준비로 옮기면 일정 연결이 풀린다
    const moved = (await patch(flight.json().id, { date: "2027-05-10" })).json();
    expect(moved).toMatchObject({ date: "2027-05-10", paidOn: null });
    const back = (await patch(flight.json().id, { date: null, paidOn: "2026-11-03" })).json();
    expect(back).toMatchObject({ date: null, paidOn: "2026-11-03", tripItemId: null });
  });

  test("준비 경비는 일정에 연결하지 않고, 결제일은 준비 경비에만", async () => {
    const { kim, trip, add, patch } = await setup();
    const item = (
      await app.inject({
        method: "POST",
        url: `/api/trips/${trip.id}/items`,
        headers: kim.h,
        payload: { date: "2027-03-01", title: "도톤보리" },
      })
    ).json();
    expect((await add({ ...ramen, date: null, tripItemId: item.id })).statusCode).toBe(400);
    expect((await add({ ...ramen, paidOn: "2026-11-02" })).statusCode).toBe(400);
    const prep = (await add({ ...ramen, date: null })).json();
    expect((await patch(prep.id, { tripItemId: item.id })).statusCode).toBe(400);
    const day = (await add(ramen)).json();
    expect((await patch(day.id, { paidOn: "2026-11-02" })).statusCode).toBe(400);
  });

  test("지우기", async () => {
    const { kim, add } = await setup();
    const e = (await add(ramen)).json();
    expect(
      (await app.inject({ method: "DELETE", url: `/api/expenses/${e.id}`, headers: kim.h }))
        .statusCode,
    ).toBe(204);
    expect(await prisma.expense.count()).toBe(0);
  });
});
