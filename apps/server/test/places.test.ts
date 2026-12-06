import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { buildApp } from "../src/app.ts";
import { disconnectDb, prisma } from "../src/db/index.ts";
import {
  categoryFromTypes,
  createPlacesClient,
  mapsUrl,
  type PlacesClient,
} from "../src/places/index.ts";
import type { WeatherClient } from "../src/weather/index.ts";

type Call = { url: URL; init: RequestInit | undefined };

function fakeFetch(fail = false) {
  const calls: Call[] = [];
  const f = (async (input: URL | string | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    calls.push({ url, init });
    if (fail) return new Response("{}", { status: 403 });
    if (url.pathname.endsWith("places:autocomplete")) {
      return Response.json({
        suggestions: [
          {
            placePrediction: {
              placeId: "P1",
              text: { text: "한림공원, 제주시 한림읍" },
              structuredFormat: {
                mainText: { text: "한림공원" },
                secondaryText: { text: "제주시 한림읍" },
              },
              types: ["park", "tourist_attraction", "point_of_interest"],
            },
          },
          { queryPrediction: { text: { text: "한림" } } },
        ],
      });
    }
    return Response.json({
      formattedAddress: "제주특별자치도 제주시 한림읍 한림로 300",
      location: { latitude: 33.389, longitude: 126.239 },
    });
  }) as typeof fetch;
  return { f, calls };
}

const session = "s".repeat(22);

describe("Google Places 클라이언트", () => {
  test("자동완성: 한국어, 여행지 근처 우선, 세션 토큰, 장소 예측만", async () => {
    const { f, calls } = fakeFetch();
    const client = createPlacesClient({ apiKey: "KEY", fetch: f });
    const result = await client.autocomplete({
      input: "한림",
      sessionToken: session,
      near: { lat: 33.5, lng: 126.5 },
    });

    expect(result).toEqual([
      { placeId: "P1", name: "한림공원", address: "제주시 한림읍", category: "sight" },
    ]);
    const call = calls[0];
    expect(call?.url.toString()).toBe("https://places.googleapis.com/v1/places:autocomplete");
    const headers = (call?.init?.headers ?? {}) as Record<string, string>;
    expect(headers["x-goog-api-key"]).toBe("KEY");
    const body = JSON.parse(String(call?.init?.body));
    expect(body).toMatchObject({
      input: "한림",
      sessionToken: session,
      languageCode: "ko",
      locationBias: { circle: { center: { latitude: 33.5, longitude: 126.5 }, radius: 50_000 } },
    });
  });

  test("여행지 고르기(region)는 도시·지역·나라만 찾는다", async () => {
    const { f, calls } = fakeFetch();
    const client = createPlacesClient({ apiKey: "KEY", fetch: f });
    await client.autocomplete({ input: "오사카", sessionToken: session, scope: "region" });
    await client.autocomplete({ input: "한림", sessionToken: session });
    const bodies = calls.map((c) => JSON.parse(String(c.init?.body)));
    expect(bodies[0].includedPrimaryTypes).toEqual(["(regions)"]);
    expect(bodies[1].includedPrimaryTypes).toBeUndefined();
  });

  test("상세: Essentials 필드만 요청하고, 이름은 넘긴 값, 지도 링크는 직접 만든다", async () => {
    const { f, calls } = fakeFetch();
    const client = createPlacesClient({ apiKey: "KEY", fetch: f });
    const detail = await client.detail({ placeId: "P1", sessionToken: session, name: "한림공원" });

    expect(detail).toEqual({
      placeId: "P1",
      name: "한림공원",
      address: "제주특별자치도 제주시 한림읍 한림로 300",
      lat: 33.389,
      lng: 126.239,
      mapUrl: mapsUrl("한림공원", "P1"),
    });
    const call = calls[0];
    expect(call?.url.pathname).toBe("/v1/places/P1");
    expect(call?.url.searchParams.get("sessionToken")).toBe(session);
    const detailHeaders = (call?.init?.headers ?? {}) as Record<string, string>;
    expect(detailHeaders["x-goog-fieldmask"]).toBe("location,formattedAddress");
    expect(mapsUrl("한림공원", "P1")).toBe(
      "https://www.google.com/maps/search/?api=1&query=%ED%95%9C%EB%A6%BC%EA%B3%B5%EC%9B%90&query_place_id=P1",
    );
  });

  test.each([
    [["lodging", "hotel"], "stay"],
    [["restaurant", "food", "point_of_interest"], "meal"],
    [["cafe", "coffee_shop", "food", "store"], "cafe"],
    [["bakery", "food"], "cafe"],
    [["cafe", "italian_restaurant", "food"], "meal"],
    [["wine_bar", "food"], "meal"],
    [["barber_shop"], null],
    [["airport"], "transport"],
    [["train_station", "transit_station"], "transport"],
    [["museum", "tourist_attraction"], "sight"],
    [["theme_park", "amusement_park", "tourist_attraction"], "activity"],
    [["public_bath", "spa"], "activity"],
    [["market", "tourist_attraction"], "shopping"],
    [["shopping_mall", "point_of_interest"], "shopping"],
    [["clothing_store", "store"], "shopping"],
    [["hotel", "restaurant"], "stay"],
    [["establishment"], null],
  ] as const)("장소 유형 %j → 분류 %s", (types, category) => {
    expect(categoryFromTypes([...types])).toBe(category);
  });

  test("Google 오류는 null", async () => {
    const { f } = fakeFetch(true);
    const client = createPlacesClient({ apiKey: "KEY", fetch: f });
    expect(await client.autocomplete({ input: "x", sessionToken: session })).toBeNull();
    expect(await client.detail({ placeId: "P1", sessionToken: session, name: "x" })).toBeNull();
  });
});

/* ── 라우트 ─────────────────────────────────────────────────────── */

let lastNear: unknown = "unset";
let lastScope: unknown = "unset";
const fakePlaces: PlacesClient = {
  autocomplete: async ({ near, scope }) => {
    lastNear = near;
    lastScope = scope;
    return [
      { placeId: "P1", name: "한림공원", address: "제주시 한림읍", category: "sight" as const },
    ];
  },
  detail: async ({ placeId, name }) => ({
    placeId,
    name,
    address: "주소",
    lat: 33.389,
    lng: 126.239,
    mapUrl: mapsUrl(name, placeId),
  }),
};
const resolveUserId = async (req: { headers: Record<string, unknown> }) =>
  (req.headers["x-test-user"] as string | undefined) ?? null;
const fakeZones: WeatherClient = {
  get: async () => null,
  hourly: async () => null,
  timeZone: async (lat) => (lat > 30 ? "Asia/Seoul" : null),
};
const app = buildApp({}, { resolveUserId, places: fakePlaces, weather: fakeZones, google: null });
const offApp = buildApp({}, { resolveUserId, places: null, weather: null, google: null });

beforeAll(async () => {
  await Promise.all([app.ready(), offApp.ready()]);
});
beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE TABLE "family" CASCADE`;
  lastNear = "unset";
});
afterAll(async () => {
  await Promise.all([app.close(), offApp.close()]);
  await disconnectDb();
});

async function user(name: string) {
  const family = await prisma.family.create({ data: { name } });
  const u = await prisma.appUser.create({
    data: { familyId: family.id, googleSub: name, email: `${name}@example.com`, displayName: name },
  });
  return { family, h: { "x-test-user": u.id } };
}

describe("장소 검색 API", () => {
  test("로그인 필요", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/places/search",
      payload: { input: "a", sessionToken: session },
    });
    expect(res.statusCode).toBe(401);
  });

  test("여행을 주면 그 여행지 근처로, 다른 가족의 여행이면 근처 없이 검색", async () => {
    const kim = await user("kim");
    const lee = await user("lee");
    const trip = await prisma.trip.create({
      data: {
        familyId: kim.family.id,
        name: "제주",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-03-02"),
        destinationName: "제주",
        destinationLat: 33.5,
        destinationLng: 126.53,
        timeZone: "Asia/Seoul",
      },
    });
    const payload = { input: "한림", sessionToken: session, tripId: trip.id };

    const mine = await app.inject({
      method: "POST",
      url: "/api/places/search",
      headers: kim.h,
      payload,
    });
    expect(mine.json()).toEqual({
      available: true,
      suggestions: [
        { placeId: "P1", name: "한림공원", address: "제주시 한림읍", category: "sight" },
      ],
    });
    expect(lastNear).toEqual({ lat: 33.5, lng: 126.53 });

    await app.inject({ method: "POST", url: "/api/places/search", headers: lee.h, payload });
    expect(lastNear).toBeNull();
  });

  test("여행지 고르기 범위(scope)를 넘기고, 시간대를 찾는다(모르면 null)", async () => {
    const kim = await user("kim");
    await app.inject({
      method: "POST",
      url: "/api/places/search",
      headers: kim.h,
      payload: { input: "오사카", sessionToken: session, scope: "region" },
    });
    expect(lastScope).toBe("region");

    const tz = await app.inject({ url: "/api/places/timezone?lat=33.5&lng=126.5", headers: kim.h });
    expect(tz.json()).toEqual({ timeZone: "Asia/Seoul" });
    const unknown = await app.inject({
      url: "/api/places/timezone?lat=10&lng=106",
      headers: kim.h,
    });
    expect(unknown.json()).toEqual({ timeZone: null });
    const bad = await app.inject({ url: "/api/places/timezone?lat=999&lng=1", headers: kim.h });
    expect(bad.statusCode).toBe(400);
    expect((await app.inject({ url: "/api/places/timezone?lat=1&lng=1" })).statusCode).toBe(401);
  });

  test("지도 설정: 브라우저 키와 Map ID가 다 있어야 켜지고, 로그인해야 받는다", async () => {
    const kim = await user("kim");
    const on = buildApp(
      {},
      {
        resolveUserId,
        places: null,
        weather: null,
        google: null,
        maps: { browserKey: "BK", mapId: "MID" },
      },
    );
    const off = buildApp(
      {},
      { resolveUserId, places: null, weather: null, google: null, maps: { browserKey: "BK" } },
    );
    await Promise.all([on.ready(), off.ready()]);
    try {
      expect((await on.inject({ url: "/api/maps/config", headers: kim.h })).json()).toEqual({
        available: true,
        apiKey: "BK",
        mapId: "MID",
      });
      expect((await off.inject({ url: "/api/maps/config", headers: kim.h })).json()).toEqual({
        available: false,
      });
      expect((await on.inject({ url: "/api/maps/config" })).statusCode).toBe(401);
    } finally {
      await Promise.all([on.close(), off.close()]);
    }
  });

  test("상세는 일정에 넣을 장소 정보를 준다", async () => {
    const kim = await user("kim");
    const res = await app.inject({
      method: "POST",
      url: "/api/places/detail",
      headers: kim.h,
      payload: { placeId: "P1", sessionToken: session, name: "한림공원" },
    });
    expect(res.json()).toMatchObject({
      name: "한림공원",
      lat: 33.389,
      mapUrl: expect.stringContaining("query_place_id=P1"),
      description: null,
    });
  });

  test("상세는 저장된 장소 설명을 함께 준다", async () => {
    const kim = await user("kim");
    await prisma.placeDescription.upsert({
      where: { placeId: "P1" },
      create: { placeId: "P1", description: "야자수 정원" },
      update: { description: "야자수 정원" },
    });
    try {
      const res = await app.inject({
        method: "POST",
        url: "/api/places/detail",
        headers: kim.h,
        payload: { placeId: "P1", sessionToken: session, name: "한림공원" },
      });
      expect(res.json()).toMatchObject({ placeId: "P1", description: "야자수 정원" });
    } finally {
      await prisma.placeDescription.deleteMany({ where: { placeId: "P1" } });
    }
  });

  test("장소 설명을 저장·조회·수정·삭제한다 (로그인 필요)", async () => {
    const kim = await user("kim");
    const lee = await user("lee");
    const url = "/api/places/ChIJ-desc_1/description";
    await prisma.placeDescription.deleteMany({ where: { placeId: "ChIJ-desc_1" } });
    try {
      expect((await app.inject({ url })).statusCode).toBe(401);
      expect((await app.inject({ url, headers: kim.h })).json()).toEqual({
        placeId: "ChIJ-desc_1",
        description: null,
      });

      const put = await app.inject({
        method: "PUT",
        url,
        headers: kim.h,
        payload: { description: "  야자수 정원  " },
      });
      expect(put.json()).toEqual({ placeId: "ChIJ-desc_1", description: "야자수 정원" });

      // 가족 공용: 다른 가족도 보고 고칠 수 있다
      await app.inject({
        method: "PUT",
        url,
        headers: lee.h,
        payload: { description: "동굴도 있는 정원" },
      });
      expect((await app.inject({ url, headers: kim.h })).json().description).toBe(
        "동굴도 있는 정원",
      );

      const empty = await app.inject({
        method: "PUT",
        url,
        headers: kim.h,
        payload: { description: "   " },
      });
      expect(empty.statusCode).toBe(400);
      const badId = await app.inject({ url: "/api/places/a%2Fb/description", headers: kim.h });
      expect(badId.statusCode).toBe(400);

      expect((await app.inject({ method: "DELETE", url, headers: kim.h })).statusCode).toBe(204);
      expect((await app.inject({ method: "DELETE", url, headers: kim.h })).statusCode).toBe(404);
    } finally {
      await prisma.placeDescription.deleteMany({ where: { placeId: "ChIJ-desc_1" } });
    }
  });

  test("키가 없으면 검색은 not_configured, 상세는 503", async () => {
    const kim = await user("kim");
    const s = await offApp.inject({
      method: "POST",
      url: "/api/places/search",
      headers: kim.h,
      payload: { input: "한림", sessionToken: session },
    });
    expect(s.json()).toEqual({ available: false, reason: "not_configured" });
    const d = await offApp.inject({
      method: "POST",
      url: "/api/places/detail",
      headers: kim.h,
      payload: { placeId: "P1", sessionToken: session, name: "x" },
    });
    expect(d.statusCode).toBe(503);
  });
});
