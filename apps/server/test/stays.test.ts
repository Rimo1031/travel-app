import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { buildApp } from "../src/app.ts";
import { disconnectDb, prisma } from "../src/db/index.ts";
import { type PlacesClient, parseMapsUrl, resolveMapLink } from "../src/places/index.ts";

/* ── 구글 지도 링크 해석 ─────────────────────────────────────────── */

describe("구글 지도 링크에서 장소 꺼내기", () => {
  test.each([
    [
      "장소 핀 좌표(!3d!4d)를 화면 중심(@)보다 먼저",
      "https://www.google.com/maps/place/%EC%95%A0%EC%9B%94+%ED%8E%9C%EC%85%98/@33.46,126.30,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d33.4627!4d126.3101",
      { name: "애월 펜션", lat: 33.4627, lng: 126.3101 },
    ],
    [
      "핀이 없으면 화면 중심",
      "https://www.google.co.kr/maps/place/Hotel+Nikko/@34.6687,135.5013,15z",
      { name: "Hotel Nikko", lat: 34.6687, lng: 135.5013 },
    ],
    [
      "q=좌표",
      "https://maps.google.com/?q=33.4996,126.5312",
      { name: null, lat: 33.4996, lng: 126.5312 },
    ],
    [
      "api=1 query=좌표",
      "https://www.google.com/maps/search/?api=1&query=35.0116%2C135.7681",
      { name: null, lat: 35.0116, lng: 135.7681 },
    ],
    [
      "/maps/search/좌표",
      "https://www.google.com/maps/search/37.5665,+126.978",
      { name: null, lat: 37.5665, lng: 126.978 },
    ],
  ])("%s", (_, url, expected) => {
    expect(parseMapsUrl(new URL(url))).toEqual(expected);
  });

  test("좌표가 없으면 이름만", () => {
    expect(parseMapsUrl(new URL("https://maps.google.com/?q=Hotel+Nikko+Osaka"))).toEqual({
      name: "Hotel Nikko Osaka",
    });
  });

  test("짧은 링크는 구글 지도 주소에 닿을 때까지 따라간다 (공유 문구 속 링크도)", async () => {
    const hops: string[] = [];
    const f = (async (input: URL | string) => {
      hops.push(String(input));
      return new Response(null, {
        status: 302,
        headers: { location: "https://www.google.com/maps/place/Stay/@33.1,126.2,15z" },
      });
    }) as typeof fetch;
    const r = await resolveMapLink("애월 숙소\nhttps://maps.app.goo.gl/AbCd123?g_st=ic", {
      fetch: f,
      places: null,
    });
    expect(r).toEqual({
      name: "Stay",
      lat: 33.1,
      lng: 126.2,
      mapUrl: "https://maps.app.goo.gl/AbCd123?g_st=ic",
    });
    expect(hops).toEqual(["https://maps.app.goo.gl/AbCd123?g_st=ic"]);
  });

  test("구글 지도가 아닌 링크는 요청하지 않고, 리다이렉트가 다른 곳으로 가면 멈춘다", async () => {
    const hops: string[] = [];
    const f = (async (input: URL | string) => {
      hops.push(String(input));
      return new Response(null, { status: 302, headers: { location: "http://169.254.169.254/" } });
    }) as typeof fetch;
    expect(await resolveMapLink("https://example.com/maps/x", { fetch: f, places: null })).toEqual({
      error: "not_maps_link",
    });
    expect(
      await resolveMapLink("https://www.google.com/search?q=x", { fetch: f, places: null }),
    ).toEqual({ error: "not_maps_link" });
    expect(hops).toEqual([]);
    expect(await resolveMapLink("https://maps.app.goo.gl/x", { fetch: f, places: null })).toEqual({
      error: "not_maps_link",
    });
    expect(hops).toEqual(["https://maps.app.goo.gl/x"]);
  });

  test("이름만 있으면 장소 검색으로 찾고, 검색이 없으면 no_location", async () => {
    const places: PlacesClient = {
      autocomplete: async ({ input }) => [
        { placeId: "P9", name: `${input} 본관`, address: null, category: "stay" },
      ],
      detail: async ({ placeId, name }) => ({
        placeId,
        name,
        address: null,
        lat: 34.67,
        lng: 135.5,
        mapUrl: "https://www.google.com/maps/search/?api=1&query=x",
      }),
    };
    const url = "https://maps.google.com/?q=Hotel+Nikko";
    expect(await resolveMapLink(url, { places })).toEqual({
      name: "Hotel Nikko 본관",
      lat: 34.67,
      lng: 135.5,
      mapUrl: url,
    });
    expect(await resolveMapLink(url, { places: null })).toEqual({ error: "no_location" });
  });
});

/* ── 숙소 API ───────────────────────────────────────────────────── */

const resolveUserId = async (req: { headers: Record<string, unknown> }) =>
  (req.headers["x-test-user"] as string | undefined) ?? null;
const app = buildApp(
  {},
  {
    resolveUserId,
    places: null,
    weather: null,
    google: null,
    linkFetch: (async () =>
      new Response(null, {
        status: 302,
        headers: { location: "https://www.google.com/maps/place/Inn/@33.1,126.2,15z" },
      })) as typeof fetch,
  },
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

async function user(name: string) {
  const family = await prisma.family.create({ data: { name } });
  const u = await prisma.appUser.create({
    data: { familyId: family.id, googleSub: name, email: `${name}@example.com`, displayName: name },
  });
  return { family, h: { "x-test-user": u.id } };
}

const trip = {
  name: "제주",
  startDate: "2027-03-01",
  endDate: "2027-03-02",
  destinationName: "제주",
  timeZone: "Asia/Seoul",
};
const inn = { name: "애월 펜션", address: "제주시 애월읍", lat: 33.46, lng: 126.31 };

describe("숙소 API", () => {
  test("여행을 만들 때 함께 저장하고, 추가·조회·삭제한다", async () => {
    const kim = await user("kim");
    const created = await app.inject({
      method: "POST",
      url: "/api/trips",
      headers: kim.h,
      payload: { ...trip, stays: [inn] },
    });
    expect(created.statusCode).toBe(201);
    const tripId = created.json().id;

    const added = await app.inject({
      method: "POST",
      url: `/api/trips/${tripId}/stays`,
      headers: kim.h,
      payload: { name: "제주 호텔", lat: 33.5, lng: 126.5, mapUrl: "https://maps.app.goo.gl/x" },
    });
    expect(added.statusCode).toBe(201);
    expect(added.json()).toMatchObject({ name: "제주 호텔", address: null, tripId });

    const list = await app.inject({ url: `/api/trips/${tripId}/stays`, headers: kim.h });
    expect(list.json().stays.map((s: { name: string }) => s.name)).toEqual([
      "애월 펜션",
      "제주 호텔",
    ]);

    const del = await app.inject({
      method: "DELETE",
      url: `/api/stays/${added.json().id}`,
      headers: kim.h,
    });
    expect(del.statusCode).toBe(204);
    const after = await app.inject({ url: `/api/trips/${tripId}/stays`, headers: kim.h });
    expect(after.json().stays).toHaveLength(1);
  });

  test("별칭: 만들 때 주고, 바꾸고, 빈 글자로 지운다 (다른 가족은 404)", async () => {
    const kim = await user("kim");
    const lee = await user("lee");
    const tripId = (
      await app.inject({
        method: "POST",
        url: "/api/trips",
        headers: kim.h,
        payload: { ...trip, stays: [{ ...inn, alias: " 첫날 숙소 " }] },
      })
    ).json().id;
    const stay = (await app.inject({ url: `/api/trips/${tripId}/stays`, headers: kim.h })).json()
      .stays[0];
    expect(stay).toMatchObject({ name: "애월 펜션", alias: "첫날 숙소" });

    const patch = (headers: Record<string, string>, alias: string | null) =>
      app.inject({ method: "PATCH", url: `/api/stays/${stay.id}`, headers, payload: { alias } });
    expect((await patch(kim.h, "바다 숙소")).json()).toMatchObject({ alias: "바다 숙소" });
    expect((await patch(kim.h, "  ")).json()).toMatchObject({ alias: null });
    expect((await patch(lee.h, "남의 숙소")).statusCode).toBe(404);
    expect((await prisma.stay.findUniqueOrThrow({ where: { id: stay.id } })).alias).toBeNull();
  });

  test("묵는 기간: 만들 때·추가할 때 주고, 바꾸고, 지운다. 별칭만 고치면 기간은 그대로", async () => {
    const kim = await user("kim");
    const long = { ...trip, endDate: "2027-03-04" };
    const tripId = (
      await app.inject({
        method: "POST",
        url: "/api/trips",
        headers: kim.h,
        payload: { ...long, stays: [{ ...inn, checkIn: "2027-03-01", checkOut: "2027-03-03" }] },
      })
    ).json().id;
    const [first] = (await app.inject({ url: `/api/trips/${tripId}/stays`, headers: kim.h })).json()
      .stays;
    expect(first).toMatchObject({ checkIn: "2027-03-01", checkOut: "2027-03-03" });

    const added = await app.inject({
      method: "POST",
      url: `/api/trips/${tripId}/stays`,
      headers: kim.h,
      payload: {
        name: "제주 호텔",
        lat: 33.5,
        lng: 126.5,
        checkIn: "2027-03-03",
        checkOut: "2027-03-04",
      },
    });
    expect(added.json()).toMatchObject({ checkIn: "2027-03-03", checkOut: "2027-03-04" });
    // 기간 없이도 추가할 수 있다
    const plain = await app.inject({
      method: "POST",
      url: `/api/trips/${tripId}/stays`,
      headers: kim.h,
      payload: { name: "게스트하우스", lat: 33.5, lng: 126.5 },
    });
    expect(plain.json()).toMatchObject({ checkIn: null, checkOut: null });

    const patch = (payload: object) =>
      app.inject({ method: "PATCH", url: `/api/stays/${first.id}`, headers: kim.h, payload });
    expect((await patch({ checkIn: "2027-03-02", checkOut: "2027-03-04" })).json()).toMatchObject({
      checkIn: "2027-03-02",
      checkOut: "2027-03-04",
      alias: null,
    });
    expect((await patch({ alias: "바다 숙소" })).json()).toMatchObject({
      alias: "바다 숙소",
      checkIn: "2027-03-02",
      checkOut: "2027-03-04",
    });
    expect((await patch({ checkIn: null, checkOut: null })).json()).toMatchObject({
      alias: "바다 숙소",
      checkIn: null,
      checkOut: null,
    });
  });

  test("묵는 기간은 여행 기간 안, 체크아웃은 체크인 뒤, 둘을 함께 (아니면 400)", async () => {
    const kim = await user("kim");
    const tripId = (
      await app.inject({ method: "POST", url: "/api/trips", headers: kim.h, payload: trip })
    ).json().id;
    const add = (period: object) =>
      app.inject({
        method: "POST",
        url: `/api/trips/${tripId}/stays`,
        headers: kim.h,
        payload: { ...inn, ...period },
      });
    const outside = await add({ checkIn: "2027-02-28", checkOut: "2027-03-01" });
    expect(outside.statusCode).toBe(400);
    expect(outside.json()).toMatchObject({ error: "stay_out_of_range" });
    expect((await add({ checkIn: "2027-03-01", checkOut: "2027-03-03" })).statusCode).toBe(400);
    expect((await add({ checkIn: "2027-03-02", checkOut: "2027-03-01" })).statusCode).toBe(400);
    expect((await add({ checkIn: "2027-03-01", checkOut: "2027-03-01" })).statusCode).toBe(400);
    expect((await add({ checkIn: "2027-03-01" })).statusCode).toBe(400);

    const ok = await add({ checkIn: "2027-03-01", checkOut: "2027-03-02" });
    expect(ok.statusCode).toBe(201);
    const patch = (payload: object) =>
      app.inject({ method: "PATCH", url: `/api/stays/${ok.json().id}`, headers: kim.h, payload });
    expect((await patch({ checkIn: "2027-03-01" })).statusCode).toBe(400);
    expect((await patch({ checkIn: "2027-03-01", checkOut: "2027-03-05" })).statusCode).toBe(400);

    // 여행을 만들 때 함께 보낸 숙소도 같은 규칙 (여행도 만들어지지 않는다)
    const created = await app.inject({
      method: "POST",
      url: "/api/trips",
      headers: kim.h,
      payload: { ...trip, stays: [{ ...inn, checkIn: "2027-03-01", checkOut: "2027-03-09" }] },
    });
    expect(created.statusCode).toBe(400);
    expect(await prisma.trip.count()).toBe(1);
  });

  test("수정(PUT)에 숙소를 보내도 무시한다", async () => {
    const kim = await user("kim");
    const tripId = (
      await app.inject({ method: "POST", url: "/api/trips", headers: kim.h, payload: trip })
    ).json().id;
    const put = await app.inject({
      method: "PUT",
      url: `/api/trips/${tripId}`,
      headers: kim.h,
      payload: { ...trip, stays: [inn] },
    });
    expect(put.statusCode).toBe(200);
    const list = await app.inject({ url: `/api/trips/${tripId}/stays`, headers: kim.h });
    expect(list.json().stays).toEqual([]);
  });

  test("다른 가족의 여행·숙소는 없는 것처럼 404", async () => {
    const kim = await user("kim");
    const lee = await user("lee");
    const tripId = (
      await app.inject({
        method: "POST",
        url: "/api/trips",
        headers: kim.h,
        payload: { ...trip, stays: [inn] },
      })
    ).json().id;
    const stayId = (await app.inject({ url: `/api/trips/${tripId}/stays`, headers: kim.h })).json()
      .stays[0].id;

    expect(
      (await app.inject({ url: `/api/trips/${tripId}/stays`, headers: lee.h })).statusCode,
    ).toBe(404);
    expect(
      (
        await app.inject({
          method: "POST",
          url: `/api/trips/${tripId}/stays`,
          headers: lee.h,
          payload: inn,
        })
      ).statusCode,
    ).toBe(404);
    expect(
      (await app.inject({ method: "DELETE", url: `/api/stays/${stayId}`, headers: lee.h }))
        .statusCode,
    ).toBe(404);
    expect(await prisma.stay.count()).toBe(1);
  });

  test("숙소는 여행마다 20곳까지", async () => {
    const kim = await user("kim");
    const stays = Array.from({ length: 20 }, (_, i) => ({ ...inn, name: `숙소 ${i}` }));
    const tripId = (
      await app.inject({
        method: "POST",
        url: "/api/trips",
        headers: kim.h,
        payload: { ...trip, stays },
      })
    ).json().id;
    const res = await app.inject({
      method: "POST",
      url: `/api/trips/${tripId}/stays`,
      headers: kim.h,
      payload: inn,
    });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: "too_many_stays" });
  });

  test("링크로 장소 꺼내기: 로그인 필요, 지도 링크가 아니면 422", async () => {
    const kim = await user("kim");
    expect(
      (
        await app.inject({
          method: "POST",
          url: "/api/places/from-link",
          payload: { url: "https://maps.app.goo.gl/x" },
        })
      ).statusCode,
    ).toBe(401);
    const ok = await app.inject({
      method: "POST",
      url: "/api/places/from-link",
      headers: kim.h,
      payload: { url: "https://maps.app.goo.gl/x" },
    });
    expect(ok.json()).toEqual({
      name: "Inn",
      lat: 33.1,
      lng: 126.2,
      mapUrl: "https://maps.app.goo.gl/x",
    });
    const bad = await app.inject({
      method: "POST",
      url: "/api/places/from-link",
      headers: kim.h,
      payload: { url: "그냥 글자" },
    });
    expect(bad.statusCode).toBe(422);
    expect(bad.json()).toMatchObject({ error: "not_maps_link" });
  });
});
