import { MAX_PACKING_ITEMS, packingTitleKey, recommendedPacking } from "@travel/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { buildApp } from "../src/app.ts";
import { disconnectDb, prisma } from "../src/db/index.ts";

const resolveUserId = async (req: { headers: Record<string, unknown> }) =>
  (req.headers["x-test-user"] as string | undefined) ?? null;
const app = buildApp({}, { resolveUserId, weather: null, places: null, google: null });

beforeAll(async () => {
  await app.ready();
});
beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE TABLE "family" CASCADE`;
});
afterAll(async () => {
  await app.close();
  await disconnectDb();
});

async function member(name: string, familyId?: string) {
  const fid = familyId ?? (await prisma.family.create({ data: { name } })).id;
  const u = await prisma.appUser.create({
    data: { familyId: fid, googleSub: name, email: `${name}@example.com`, displayName: name },
  });
  return { id: u.id, familyId: fid, h: { "x-test-user": u.id } };
}

const osaka = {
  name: "오사카",
  startDate: "2027-03-01",
  endDate: "2027-03-03",
  destinationName: "오사카",
  timeZone: "Asia/Tokyo",
};

async function setup() {
  const kim = await member("kim");
  const lee = await member("lee", kim.familyId); // 같은 가족
  const park = await member("park"); // 다른 가족
  const newTrip = async (h = kim.h) =>
    (await app.inject({ method: "POST", url: "/api/trips", headers: h, payload: osaka })).json();
  const trip = await newTrip();
  const add = (payload: object, tripId = trip.id, h = kim.h) =>
    app.inject({ method: "POST", url: `/api/trips/${tripId}/packing`, headers: h, payload });
  const list = (tripId = trip.id, h = kim.h) =>
    app.inject({ url: `/api/trips/${tripId}/packing`, headers: h });
  const titles = async (tripId = trip.id) =>
    (await list(tripId)).json().items.map((i: { title: string }) => i.title);
  return { kim, lee, park, trip, newTrip, add, list, titles };
}

describe("준비물 API", () => {
  test("추가: 수량은 기본 1, 1–99만, 목록 끝에 붙는다", async () => {
    const { add, list } = await setup();
    const a = await add({ title: " 여권 ", category: "essentials" });
    expect(a.statusCode).toBe(201);
    expect(a.json()).toMatchObject({
      title: "여권",
      quantity: 1,
      category: "essentials",
      memo: null,
      checkedAt: null,
    });
    expect((await add({ title: "양말", quantity: 3, category: "clothing" })).json()).toMatchObject({
      quantity: 3,
    });
    expect((await add({ title: "x", quantity: 0 })).statusCode).toBe(400);
    expect((await add({ title: "x", quantity: 100 })).statusCode).toBe(400);
    expect((await add({ title: "  " })).statusCode).toBe(400);
    const items = (await list()).json().items;
    expect(items.map((i: { title: string }) => i.title)).toEqual(["여권", "양말"]);
    expect(items[1].position).toBeGreaterThan(items[0].position);
  });

  test("고치기: 빠진 필드는 그대로, null은 지운다", async () => {
    const { kim, add } = await setup();
    const item = (await add({ title: "충전기", memo: "C타입", category: "electronics" })).json();
    const r = await app.inject({
      method: "PATCH",
      url: `/api/packing/${item.id}`,
      headers: kim.h,
      payload: { quantity: 2, memo: null },
    });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({
      title: "충전기",
      quantity: 2,
      memo: null,
      category: "electronics",
    });
    const bad = await app.inject({
      method: "PATCH",
      url: `/api/packing/${item.id}`,
      headers: kim.h,
      payload: { quantity: 100 },
    });
    expect(bad.statusCode).toBe(400);
  });

  test("준비물은 사람마다 따로: 같은 가족이라도 남의 것은 보이지도 바뀌지도 않는다", async () => {
    const { kim, lee, trip, newTrip, add, list, titles } = await setup();
    const kims = (await add({ title: "여권" })).json();
    await add({ title: "양말" });
    // 이씨는 같은 여행에서 빈 목록으로 시작하고, 자기 것만 더한다
    expect((await list(trip.id, lee.h)).json().items).toEqual([]);
    const lees = (await add({ title: "여권" }, trip.id, lee.h)).json();
    expect(lees.position).toBe(0);
    expect((await list(trip.id, lee.h)).json().items.map((i: { id: string }) => i.id)).toEqual([
      lees.id,
    ]);
    expect(await titles()).toEqual(["여권", "양말"]);

    for (const [method, url] of [
      ["PATCH", `/api/packing/${kims.id}`],
      ["DELETE", `/api/packing/${kims.id}`],
      ["PUT", `/api/packing/${kims.id}/check`],
      ["DELETE", `/api/packing/${kims.id}/check`],
    ] as const) {
      const r = await app.inject({
        method,
        url,
        headers: lee.h,
        payload: method === "PATCH" ? { title: "x" } : undefined,
      });
      expect(r.statusCode, `${method} ${url}`).toBe(404);
    }
    // 순서에 남의 id를 넣으면 어긋남
    const order = await app.inject({
      method: "PUT",
      url: `/api/trips/${trip.id}/packing/order`,
      headers: lee.h,
      payload: { ids: [kims.id, lees.id] },
    });
    expect(order.json().error).toBe("packing_order_mismatch");
    // 체크 모두 풀기·비우기도 내 것만
    await app.inject({ method: "PUT", url: `/api/packing/${kims.id}/check`, headers: kim.h });
    const uncheck = await app.inject({
      method: "DELETE",
      url: `/api/trips/${trip.id}/packing/checks?leg=out`,
      headers: lee.h,
    });
    expect(uncheck.json()).toEqual({ unchecked: 0 });
    const clear = await app.inject({
      method: "DELETE",
      url: `/api/trips/${trip.id}/packing`,
      headers: lee.h,
    });
    expect(clear.json()).toEqual({ deleted: 1 });
    expect((await list()).json().items).toMatchObject([
      { title: "여권", checkedAt: expect.any(String) },
      { title: "양말" },
    ]);
    // 지난 여행에서 가져오기·기본 목록으로 저장도 내 것만
    const next = await newTrip(lee.h);
    const imp = await app.inject({
      method: "POST",
      url: `/api/trips/${next.id}/packing/import`,
      headers: lee.h,
      payload: { from: "trip", tripId: trip.id },
    });
    expect(imp.json()).toMatchObject({ added: 0, items: [] });
    const save = await app.inject({
      method: "POST",
      url: `/api/trips/${trip.id}/packing/save-as-template`,
      headers: lee.h,
    });
    expect(save.json().items).toEqual([]);
  });

  test("체크·해제는 멱등이고 처음 체크한 시각이 남으며, 편집 시각은 그대로", async () => {
    const { kim, add } = await setup();
    const item = (await add({ title: "여권" })).json();
    const check = (method: "PUT" | "DELETE" = "PUT") =>
      app.inject({ method, url: `/api/packing/${item.id}/check`, headers: kim.h });
    const first = (await check()).json();
    expect(first).toMatchObject({ updatedAt: item.updatedAt });
    expect(first.checkedAt).not.toBeNull();
    const again = (await check()).json();
    expect(again).toMatchObject({ checkedAt: first.checkedAt });
    const off = (await check("DELETE")).json();
    expect(off).toMatchObject({ checkedAt: null, updatedAt: item.updatedAt });
    expect((await check("DELETE")).json()).toMatchObject({ checkedAt: null });
  });

  test("돌아올 때 체크는 출발할 때 체크와 따로이고, 단계별로 모두 풀 수 있다", async () => {
    const { kim, park, trip, add, list } = await setup();
    const item = (await add({ title: "충전기" })).json();
    const other = (await add({ title: "여권" })).json();
    const check = (id: string, leg: string, h = kim.h, method: "PUT" | "DELETE" = "PUT") =>
      app.inject({ method, url: `/api/packing/${id}/check?leg=${leg}`, headers: h });

    expect((await check(item.id, "out")).json()).toMatchObject({ returnCheckedAt: null });
    const back = (await check(item.id, "return")).json();
    expect(back.checkedAt).not.toBeNull();
    expect(back.returnCheckedAt).not.toBeNull();
    expect(back.updatedAt).toBe(item.updatedAt);
    // 멱등: 다시 체크해도 처음 시각 그대로
    expect((await check(item.id, "return")).json().returnCheckedAt).toBe(back.returnCheckedAt);
    expect((await check(item.id, "sideways")).statusCode).toBe(400);
    await check(other.id, "return");

    const uncheck = (leg: string, h = kim.h) =>
      app.inject({
        method: "DELETE",
        url: `/api/trips/${trip.id}/packing/checks?leg=${leg}`,
        headers: h,
      });
    expect((await uncheck("return", park.h)).statusCode).toBe(404);
    expect((await uncheck("return")).json()).toEqual({ unchecked: 2 });
    const items = (await list()).json().items;
    expect(items.every((i: { returnCheckedAt: null }) => i.returnCheckedAt === null)).toBe(true);
    // 출발할 때 체크는 그대로, 편집 시각도 그대로
    expect(items[0]).toMatchObject({ checkedAt: back.checkedAt, updatedAt: item.updatedAt });
    expect((await uncheck("out")).json()).toEqual({ unchecked: 1 });
  });

  test("다른 가족의 준비물은 보이지도 바뀌지도 않는다", async () => {
    const { park, trip, add, list } = await setup();
    const item = (await add({ title: "여권" })).json();
    expect((await list(trip.id, park.h)).statusCode).toBe(404);
    expect((await add({ title: "몰래" }, trip.id, park.h)).statusCode).toBe(404);
    for (const [method, url] of [
      ["PATCH", `/api/packing/${item.id}`],
      ["DELETE", `/api/packing/${item.id}`],
      ["PUT", `/api/packing/${item.id}/check`],
      ["DELETE", `/api/packing/${item.id}/check`],
    ] as const) {
      const r = await app.inject({
        method,
        url,
        headers: park.h,
        payload: method === "PATCH" ? { title: "x" } : undefined,
      });
      expect(r.statusCode, `${method} ${url}`).toBe(404);
    }
    const order = await app.inject({
      method: "PUT",
      url: `/api/trips/${trip.id}/packing/order`,
      headers: park.h,
      payload: { ids: [item.id] },
    });
    expect(order.statusCode).toBe(404);
    // 다른 가족 여행에서 가져오기·다른 가족 여행으로 기본 목록 저장
    const parkTrip = (
      await app.inject({ method: "POST", url: "/api/trips", headers: park.h, payload: osaka })
    ).json();
    const imp = await app.inject({
      method: "POST",
      url: `/api/trips/${parkTrip.id}/packing/import`,
      headers: park.h,
      payload: { from: "trip", tripId: trip.id },
    });
    expect(imp.statusCode).toBe(404);
    const save = await app.inject({
      method: "POST",
      url: `/api/trips/${trip.id}/packing/save-as-template`,
      headers: park.h,
    });
    expect(save.statusCode).toBe(404);
    expect((await list()).json().items).toHaveLength(1);
  });

  test("비우기: 그 여행의 준비물만 모두 지우고, 다른 가족은 404", async () => {
    const { kim, park, trip, newTrip, add, list } = await setup();
    await add({ title: "여권" });
    await add({ title: "양말", quantity: 3 });
    const other = await newTrip();
    await add({ title: "우산" }, other.id);
    const clear = (tripId: string, h: Record<string, string>) =>
      app.inject({ method: "DELETE", url: `/api/trips/${tripId}/packing`, headers: h });

    expect((await clear(trip.id, park.h)).statusCode).toBe(404);
    expect((await list()).json().items).toHaveLength(2);

    const r = await clear(trip.id, kim.h);
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ deleted: 2 });
    expect((await list()).json().items).toEqual([]);
    expect((await list(other.id)).json().items).toHaveLength(1);
    expect((await clear(trip.id, kim.h)).json()).toEqual({ deleted: 0 });
  });

  test("순서 바꾸기: 모든 id를 원하는 순서로, 어긋나면 400", async () => {
    const { kim, trip, add, titles } = await setup();
    const a = (await add({ title: "A" })).json();
    const b = (await add({ title: "B" })).json();
    const c = (await add({ title: "C" })).json();
    const order = (ids: string[]) =>
      app.inject({
        method: "PUT",
        url: `/api/trips/${trip.id}/packing/order`,
        headers: kim.h,
        payload: { ids },
      });
    const r = await order([c.id, a.id, b.id]);
    expect(r.statusCode).toBe(200);
    expect(await titles()).toEqual(["C", "A", "B"]);
    expect((await order([c.id, a.id])).json().error).toBe("packing_order_mismatch");
    expect((await order([c.id, a.id, a.id])).json().error).toBe("packing_order_mismatch");
    // 새 항목은 여전히 끝에
    await add({ title: "D" });
    expect(await titles()).toEqual(["C", "A", "B", "D"]);
  });

  test("기본 목록: 통째로 바꾸고, 같은 이름은 400", async () => {
    const { kim, lee } = await setup();
    const put = (items: object[]) =>
      app.inject({
        method: "PUT",
        url: "/api/me/packing-template",
        headers: kim.h,
        payload: { items },
      });
    const r = await put([
      { title: "여권", category: "essentials" },
      { title: "양말", quantity: 4 },
    ]);
    expect(r.statusCode).toBe(200);
    expect(r.json().items).toMatchObject([
      { title: "여권", quantity: 1, category: "essentials", position: 0 },
      { title: "양말", quantity: 4, category: null, position: 1 },
    ]);
    expect((await put([{ title: "여권" }, { title: " 여권" }])).statusCode).toBe(400);
    const get = await app.inject({ url: "/api/me/packing-template", headers: kim.h });
    expect(get.json().items.map((i: { title: string }) => i.title)).toEqual(["여권", "양말"]);
    // 기본 목록도 사람마다 따로
    const lees = await app.inject({ url: "/api/me/packing-template", headers: lee.h });
    expect(lees.json().items).toEqual([]);
  });

  test("기본 목록에서 가져오기: 같은 제목은 건너뛰고, 수량은 복사, 체크는 비운다", async () => {
    const { kim, trip, add, list } = await setup();
    await app.inject({
      method: "PUT",
      url: "/api/me/packing-template",
      headers: kim.h,
      payload: {
        items: [
          { title: "Passport", category: "essentials" },
          { title: "양말", quantity: 4, category: "clothing", memo: "두꺼운 것" },
        ],
      },
    });
    const mine = (await add({ title: " passport ", quantity: 2 })).json();
    await app.inject({ method: "PUT", url: `/api/packing/${mine.id}/check`, headers: kim.h });

    const r = await app.inject({
      method: "POST",
      url: `/api/trips/${trip.id}/packing/import`,
      headers: kim.h,
      payload: { from: "template" },
    });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ added: 1, skipped: 1 });
    const items = (await list()).json().items;
    expect(items).toHaveLength(2);
    // 원래 항목은 그대로
    expect(items[0]).toMatchObject({ title: "passport", quantity: 2 });
    expect(items[0].checkedAt).not.toBeNull();
    expect(items[1]).toMatchObject({
      title: "양말",
      quantity: 4,
      category: "clothing",
      memo: "두꺼운 것",
      checkedAt: null,
    });
  });

  test("지난 여행에서 가져오기 → 지금 목록을 기본 목록으로", async () => {
    const { kim, trip, newTrip, add, titles } = await setup();
    await add({ title: "여권" });
    const socks = (await add({ title: "양말", quantity: 3 })).json();
    await app.inject({ method: "PUT", url: `/api/packing/${socks.id}/check`, headers: kim.h });
    await add({ title: "여권" }); // 같은 여행 안의 중복은 허용

    const next = await newTrip();
    const r = await app.inject({
      method: "POST",
      url: `/api/trips/${next.id}/packing/import`,
      headers: kim.h,
      payload: { from: "trip", tripId: trip.id },
    });
    expect(r.json()).toMatchObject({ added: 2, skipped: 1 });
    expect(r.json().items).toMatchObject([
      { title: "여권", quantity: 1 },
      { title: "양말", quantity: 3, checkedAt: null },
    ]);
    expect(await titles(next.id)).toEqual(["여권", "양말"]);

    const save = await app.inject({
      method: "POST",
      url: `/api/trips/${trip.id}/packing/save-as-template`,
      headers: kim.h,
    });
    expect(save.statusCode).toBe(200);
    expect(save.json().items).toMatchObject([
      { title: "여권", quantity: 1, position: 0 },
      { title: "양말", quantity: 3, position: 1 },
    ]);
  });

  test("추천 목록에서 가져오기: 수량 1, 이미 있는 이름은 건너뛴다", async () => {
    const { kim, trip, add, list } = await setup();
    await add({ title: "여권", quantity: 2 });
    const r = await app.inject({
      method: "POST",
      url: `/api/trips/${trip.id}/packing/import`,
      headers: kim.h,
      payload: { from: "recommended" },
    });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ added: recommendedPacking.length - 1, skipped: 1 });
    const items = (await list()).json().items;
    expect(items[0]).toMatchObject({ title: "여권", quantity: 2 });
    expect(items).toHaveLength(recommendedPacking.length);
    expect(items.slice(1).every((i: { quantity: number }) => i.quantity === 1)).toBe(true);
    expect(items.find((i: { title: string }) => i.title === "보조배터리")).toMatchObject({
      category: "essentials",
    });
    expect(items.find((i: { title: string }) => i.title === "환전")).toMatchObject({
      category: "todo",
    });
  });

  test("초기화(replace): 지금 목록을 지우고 가져온 것으로 다시 채운다", async () => {
    const { kim, trip, newTrip, add, list } = await setup();
    await add({ title: "여권", quantity: 2 });
    await add({ title: "낡은 메모장" });
    const imp = (payload: object, tripId = trip.id) =>
      app.inject({
        method: "POST",
        url: `/api/trips/${tripId}/packing/import`,
        headers: kim.h,
        payload,
      });

    const r = await imp({ from: "recommended", replace: true });
    expect(r.json()).toMatchObject({ removed: 2, added: recommendedPacking.length, skipped: 0 });
    const items = (await list()).json().items;
    expect(items).toHaveLength(recommendedPacking.length);
    expect(items.find((i: { title: string }) => i.title === "여권").quantity).toBe(1);
    expect(items.some((i: { title: string }) => i.title === "낡은 메모장")).toBe(false);

    // 다른 여행으로 초기화: 이 여행 목록이 그대로 복사된다. 덧붙이기는 removed 0
    const next = await newTrip();
    await add({ title: "우산" }, next.id);
    expect(
      (await imp({ from: "trip", tripId: trip.id, replace: true }, next.id)).json(),
    ).toMatchObject({
      removed: 1,
      added: recommendedPacking.length,
    });
    expect((await imp({ from: "recommended" }, next.id)).json()).toMatchObject({
      removed: 0,
      added: 0,
    });
  });

  test("추천 목록은 이름이 겹치지 않고 기본 목록으로 그대로 저장할 수 있다", async () => {
    const { kim } = await setup();
    const keys = new Set(recommendedPacking.map((r) => packingTitleKey(r.title)));
    expect(keys.size).toBe(recommendedPacking.length);
    const r = await app.inject({
      method: "PUT",
      url: "/api/me/packing-template",
      headers: kim.h,
      payload: { items: recommendedPacking },
    });
    expect(r.statusCode).toBe(200);
  });

  test(`여행마다 ${MAX_PACKING_ITEMS}개까지 (가져오기 포함)`, async () => {
    const { kim, trip, add } = await setup();
    await app.inject({
      method: "PUT",
      url: "/api/me/packing-template",
      headers: kim.h,
      payload: {
        items: Array.from({ length: MAX_PACKING_ITEMS }, (_, i) => ({ title: `물건 ${i}` })),
      },
    });
    await add({ title: "따로 넣은 것" });
    const r = await app.inject({
      method: "POST",
      url: `/api/trips/${trip.id}/packing/import`,
      headers: kim.h,
      payload: { from: "template" },
    });
    expect(r.statusCode).toBe(400);
    expect(r.json().error).toBe("too_many_packing_items");
    expect(await prisma.packingItem.count({ where: { tripId: trip.id } })).toBe(1);
  });
});
