import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { buildApp } from "../src/app.ts";
import { disconnectDb, prisma } from "../src/db/index.ts";

// 테스트 전용: x-test-user 헤더의 사용자 ID를 '검증된 사용자'로 본다. 실제 앱에는 없는 경로다.
const app = buildApp(
  {},
  { resolveUserId: async (req) => (req.headers["x-test-user"] as string | undefined) ?? null },
);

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

async function makeUser(name: string) {
  const family = await prisma.family.create({ data: { name: `${name}네` } });
  return prisma.appUser.create({
    data: {
      familyId: family.id,
      googleSub: `sub-${name}`,
      email: `${name}@example.com`,
      displayName: name,
    },
  });
}

const jeju = {
  name: "제주 가족여행",
  startDate: "2027-03-01",
  endDate: "2027-03-04",
  destinationName: "제주",
  timeZone: "Asia/Seoul",
};

function as(userId: string) {
  return { "x-test-user": userId };
}

describe("인증", () => {
  test("로그인하지 않으면 401", async () => {
    const res = await app.inject({ method: "GET", url: "/api/trips" });
    expect(res.statusCode).toBe(401);
    expect(res.json()).toMatchObject({ error: "unauthorized" });
  });

  test("/api/me는 내 정보와 가족 이름을 준다", async () => {
    const kim = await makeUser("kim");
    const res = await app.inject({ method: "GET", url: "/api/me", headers: as(kim.id) });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      userId: kim.id,
      displayName: "kim",
      email: "kim@example.com",
      avatarUrl: null,
      familyName: "kim네",
    });
  });
});

describe("여행·일정 API", () => {
  test("여행을 만들고, 일정을 넣고, 옮기고, 기간을 줄인다", async () => {
    const kim = await makeUser("kim");
    const h = as(kim.id);

    const created = await app.inject({
      method: "POST",
      url: "/api/trips",
      headers: h,
      payload: jeju,
    });
    expect(created.statusCode).toBe(201);
    const trip = created.json();

    const a = await app.inject({
      method: "POST",
      url: `/api/trips/${trip.id}/items`,
      headers: h,
      payload: { date: "2027-03-01", title: "공항 도착", category: "transport" },
    });
    expect(a.statusCode).toBe(201);
    await app.inject({
      method: "POST",
      url: `/api/trips/${trip.id}/items`,
      headers: h,
      payload: { date: "2027-03-04", title: "출발" },
    });

    const moved = await app.inject({
      method: "POST",
      url: `/api/items/${a.json().id}/move`,
      headers: h,
      payload: { date: "2027-03-02", index: 0 },
    });
    expect(moved.statusCode).toBe(200);
    expect(moved.json().items.map((i: { title: string }) => i.title)).toEqual(["공항 도착"]);

    const shrunk = await app.inject({
      method: "PUT",
      url: `/api/trips/${trip.id}`,
      headers: h,
      payload: { ...jeju, endDate: "2027-03-03" },
    });
    expect(shrunk.statusCode).toBe(200);
    expect(shrunk.json().removedItemCount).toBe(1);

    const items = await app.inject({
      method: "GET",
      url: `/api/trips/${trip.id}/items`,
      headers: h,
    });
    expect(items.json().items.map((i: { date: string }) => i.date)).toEqual(["2027-03-02"]);
  });

  test("여행 ID는 URL용 짧은 무작위 문자열이고, UUID나 다른 형식은 400", async () => {
    const kim = await makeUser("kim");
    const h = as(kim.id);
    const a = (
      await app.inject({ method: "POST", url: "/api/trips", headers: h, payload: jeju })
    ).json();
    const b = (
      await app.inject({ method: "POST", url: "/api/trips", headers: h, payload: jeju })
    ).json();
    expect(a.id).toMatch(/^[A-Za-z0-9_-]{10}$/);
    expect(a.id).not.toBe(b.id);

    for (const bad of ["3f2a9c1e-7b4d-4e8a-9f21-6c0d5e8b1a47", "short", "has%20space1"]) {
      const res = await app.inject({ method: "GET", url: `/api/trips/${bad}`, headers: h });
      expect(res.statusCode, bad).toBe(400);
    }
  });

  test("여러 일정을 한 번에 그날 맨 뒤에 순서대로 추가하고, 하나라도 틀리면 아무것도 넣지 않는다", async () => {
    const kim = await makeUser("kim");
    const h = as(kim.id);
    const trip = (
      await app.inject({ method: "POST", url: "/api/trips", headers: h, payload: jeju })
    ).json();
    await app.inject({
      method: "POST",
      url: `/api/trips/${trip.id}/items`,
      headers: h,
      payload: { date: "2027-03-02", title: "아침" },
    });

    const bulk = await app.inject({
      method: "POST",
      url: `/api/trips/${trip.id}/items/bulk`,
      headers: h,
      payload: {
        date: "2027-03-02",
        items: [
          {
            title: "한림공원",
            category: "sight",
            placeName: "한림공원",
            placeLat: 33.389,
            placeLng: 126.239,
          },
          { title: "협재 카페", category: "meal" },
          { title: "오설록" },
        ],
      },
    });
    expect(bulk.statusCode).toBe(201);
    expect(
      bulk.json().items.map((i: { title: string; position: number }) => `${i.position} ${i.title}`),
    ).toEqual(["1 한림공원", "2 협재 카페", "3 오설록"]);

    const bad = await app.inject({
      method: "POST",
      url: `/api/trips/${trip.id}/items/bulk`,
      headers: h,
      payload: { date: "2027-03-09", items: [{ title: "x" }, { title: "y" }] },
    });
    expect(bad.statusCode).toBe(400);
    const empty = await app.inject({
      method: "POST",
      url: `/api/trips/${trip.id}/items/bulk`,
      headers: h,
      payload: { date: "2027-03-02", items: [] },
    });
    expect(empty.statusCode).toBe(400);
    const all = await app.inject({ method: "GET", url: `/api/trips/${trip.id}/items`, headers: h });
    expect(all.json().items).toHaveLength(4);
  });

  test("입력 검증: 기간 역전, 모르는 시간대, 기간 밖 날짜는 400", async () => {
    const kim = await makeUser("kim");
    const h = as(kim.id);
    const bad1 = await app.inject({
      method: "POST",
      url: "/api/trips",
      headers: h,
      payload: { ...jeju, endDate: "2027-02-01" },
    });
    expect(bad1.statusCode).toBe(400);
    const bad2 = await app.inject({
      method: "POST",
      url: "/api/trips",
      headers: h,
      payload: { ...jeju, timeZone: "Mars/Base" },
    });
    expect(bad2.statusCode).toBe(400);

    const trip = (
      await app.inject({ method: "POST", url: "/api/trips", headers: h, payload: jeju })
    ).json();
    const out = await app.inject({
      method: "POST",
      url: `/api/trips/${trip.id}/items`,
      headers: h,
      payload: { date: "2027-03-09", title: "x" },
    });
    expect(out.statusCode).toBe(400);
    expect(out.json()).toMatchObject({ error: "date_out_of_range" });
  });

  test("요청에 familyId를 넣어도 무시하고 세션의 가족에 만든다", async () => {
    const kim = await makeUser("kim");
    const lee = await makeUser("lee");
    const res = await app.inject({
      method: "POST",
      url: "/api/trips",
      headers: as(kim.id),
      payload: { ...jeju, familyId: lee.familyId },
    });
    expect(res.statusCode).toBe(201);
    const row = await prisma.trip.findUniqueOrThrow({ where: { id: res.json().id } });
    expect(row.familyId).toBe(kim.familyId);
  });

  test("다른 가족의 여행·일정은 모두 404", async () => {
    const kim = await makeUser("kim");
    const lee = await makeUser("lee");
    const trip = (
      await app.inject({ method: "POST", url: "/api/trips", headers: as(kim.id), payload: jeju })
    ).json();
    const item = (
      await app.inject({
        method: "POST",
        url: `/api/trips/${trip.id}/items`,
        headers: as(kim.id),
        payload: { date: "2027-03-01", title: "공항 도착" },
      })
    ).json();

    const attempts = [
      { method: "GET", url: `/api/trips/${trip.id}` },
      { method: "PUT", url: `/api/trips/${trip.id}`, payload: jeju },
      { method: "DELETE", url: `/api/trips/${trip.id}` },
      { method: "GET", url: `/api/trips/${trip.id}/items` },
      {
        method: "POST",
        url: `/api/trips/${trip.id}/items`,
        payload: { date: "2027-03-01", title: "x" },
      },
      {
        method: "POST",
        url: `/api/trips/${trip.id}/items/bulk`,
        payload: { date: "2027-03-01", items: [{ title: "x" }] },
      },
      { method: "PATCH", url: `/api/items/${item.id}`, payload: { title: "x" } },
      {
        method: "POST",
        url: `/api/items/${item.id}/move`,
        payload: { date: "2027-03-02", index: 0 },
      },
      { method: "DELETE", url: `/api/items/${item.id}` },
    ] as const;
    for (const a of attempts) {
      const res = await app.inject({ ...a, headers: as(lee.id) });
      expect(res.statusCode, `${a.method} ${a.url}`).toBe(404);
    }
    const list = await app.inject({ method: "GET", url: "/api/trips", headers: as(lee.id) });
    expect(list.json()).toEqual({ trips: [] });
  });
});

describe("방문함 체크·해제 API", () => {
  test("PUT으로 체크, DELETE로 해제. 같은 요청을 다시 보내도 결과가 같다. 다른 가족이면 404", async () => {
    const kim = await makeUser("kim");
    const lee = await makeUser("lee");
    const h = { "x-test-user": kim.id };
    const trip = (
      await app.inject({ method: "POST", url: "/api/trips", headers: h, payload: jeju })
    ).json();
    const item = (
      await app.inject({
        method: "POST",
        url: `/api/trips/${trip.id}/items`,
        headers: h,
        payload: { date: "2027-03-01", title: "한림공원" },
      })
    ).json();
    const url = `/api/items/${item.id}/visit`;

    const put1 = await app.inject({ method: "PUT", url, headers: h });
    const put2 = await app.inject({ method: "PUT", url, headers: h });
    expect(put1.statusCode).toBe(200);
    expect(put1.json().visitedAt).toEqual(expect.any(String));
    expect(put2.json().visitedAt).toBe(put1.json().visitedAt);

    const del1 = await app.inject({ method: "DELETE", url, headers: h });
    const del2 = await app.inject({ method: "DELETE", url, headers: h });
    expect([del1.statusCode, del2.statusCode]).toEqual([200, 200]);
    expect([del1.json().visitedAt, del2.json().visitedAt]).toEqual([null, null]);

    const other = { "x-test-user": lee.id };
    expect((await app.inject({ method: "PUT", url, headers: other })).statusCode).toBe(404);
    expect((await app.inject({ method: "DELETE", url, headers: other })).statusCode).toBe(404);
    expect((await app.inject({ method: "PUT", url })).statusCode).toBe(401);
  });
});
