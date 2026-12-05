import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { buildApp } from "../src/app.ts";
import { disconnectDb, prisma } from "../src/db/index.ts";
import {
  createWeatherClient,
  groupDaily,
  type WeatherClient,
  weatherKind,
} from "../src/weather/index.ts";

/* ── OpenWeather 응답 모양의 가짜 ───────────────────────────────── */

/** KST "YYYY-MM-DDTHH" → unix 초 */
const kst = (s: string) => Date.parse(`${s}:00:00+09:00`) / 1000;

const forecastBody = {
  list: [
    // 3월 1일(KST): 09시 맑음 8~10도, 12시 비 30% 11~13도, 21시 6~7도
    {
      dt: kst("2027-03-01T09"),
      main: { temp_min: 8, temp_max: 10 },
      weather: [{ id: 800, description: "맑음" }],
      pop: 0,
    },
    {
      dt: kst("2027-03-01T12"),
      main: { temp_min: 11, temp_max: 13 },
      weather: [{ id: 500, description: "실 비" }],
      pop: 0.3,
    },
    {
      dt: kst("2027-03-01T21"),
      main: { temp_min: 6, temp_max: 7 },
      weather: [{ id: 803, description: "튼구름" }],
    },
    // 3월 2일(KST) 00시
    {
      dt: kst("2027-03-02T00"),
      main: { temp_min: 5, temp_max: 5.55 },
      weather: [{ id: 801, description: "약간의 구름" }],
      pop: 0.1,
    },
  ],
};
const currentBody = {
  weather: [{ id: 802, description: "구름조금" }],
  main: { temp: 12.34, feels_like: 10.06 },
};

function fakeFetch(opts: { fail?: boolean } = {}) {
  const calls: URL[] = [];
  const f = (async (input: URL | string | Request) => {
    const url = new URL(String(input));
    calls.push(url);
    if (opts.fail) return new Response("{}", { status: 401 });
    const body = url.pathname.endsWith("/forecast") ? forecastBody : currentBody;
    return new Response(JSON.stringify(body), { status: 200 });
  }) as typeof fetch;
  return { f, calls };
}

describe("OpenWeather 클라이언트", () => {
  test("현재 날씨와 현지 날짜별 예보를 만든다", async () => {
    const { f, calls } = fakeFetch();
    const client = createWeatherClient({ apiKey: "k", fetch: f });
    const report = await client.get(33.4996, 126.5312, "Asia/Seoul");

    expect(report?.current).toEqual({
      kind: "partly",
      description: "구름조금",
      tempC: 12.3,
      feelsLikeC: 10.1,
    });
    expect(report?.daily).toEqual([
      { date: "2027-03-01", kind: "rain", description: "실 비", highC: 13, lowC: 6, pop: 0.3 },
      {
        date: "2027-03-02",
        kind: "partly",
        description: "약간의 구름",
        highC: 5.6,
        lowC: 5,
        pop: 0.1,
      },
    ]);
    expect(calls.map((u) => u.pathname)).toEqual(["/data/2.5/weather", "/data/2.5/forecast"]);
    expect(calls[0]?.searchParams.get("units")).toBe("metric");
    expect(calls[0]?.searchParams.get("lang")).toBe("kr");
  });

  test("날짜는 여행지 시간대로 나눈다", () => {
    // KST 3월 1일 09시 = 파리 3월 1일 01시, KST 3월 2일 00시 = 파리 3월 1일 16시
    const days = groupDaily(forecastBody.list, "Europe/Paris");
    expect(days.map((d) => d.date)).toEqual(["2027-03-01"]);
  });

  test("같은 좌표는 캐시하고, 실패는 null이며 캐시하지 않는다", async () => {
    const ok = fakeFetch();
    const client = createWeatherClient({ apiKey: "k", fetch: ok.f });
    await client.get(33.4996, 126.5312, "Asia/Seoul");
    await client.get(33.4999, 126.5309, "Asia/Seoul");
    expect(ok.calls).toHaveLength(2);

    const bad = fakeFetch({ fail: true });
    const failing = createWeatherClient({ apiKey: "k", fetch: bad.f });
    expect(await failing.get(1, 1, "UTC")).toBeNull();
    await new Promise((r) => setTimeout(r, 0));
    expect(await failing.get(1, 1, "UTC")).toBeNull();
    expect(bad.calls).toHaveLength(4);
  });

  test.each([
    [211, "thunder"],
    [301, "rain"],
    [502, "rain"],
    [601, "snow"],
    [741, "fog"],
    [800, "clear"],
    [802, "partly"],
    [804, "cloudy"],
  ] as const)("날씨 코드 %i → %s", (id, kind) => {
    expect(weatherKind(id)).toBe(kind);
  });
});

/* ── /api/trips/:id/weather ─────────────────────────────────────── */

const fakeWeather: WeatherClient = {
  get: async () => ({
    current: { kind: "clear", description: "맑음", tempC: 14, feelsLikeC: 13 },
    daily: [
      { date: "2027-02-28", kind: "clear", description: "맑음", highC: 10, lowC: 3, pop: 0 },
      { date: "2027-03-01", kind: "rain", description: "비", highC: 11, lowC: 5, pop: 0.8 },
    ],
  }),
};
const resolveUserId = async (req: { headers: Record<string, unknown> }) =>
  (req.headers["x-test-user"] as string | undefined) ?? null;
const app = buildApp({}, { resolveUserId, weather: fakeWeather });
const noKeyApp = buildApp({}, { resolveUserId, weather: null });

beforeAll(async () => {
  await Promise.all([app.ready(), noKeyApp.ready()]);
});
beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE TABLE "family" CASCADE`;
});
afterAll(async () => {
  await Promise.all([app.close(), noKeyApp.close()]);
  await disconnectDb();
});

async function setup(coords: boolean) {
  const family = await prisma.family.create({ data: { name: "김씨네" } });
  const user = await prisma.appUser.create({
    data: { familyId: family.id, cognitoSub: "s", email: "a@example.com", displayName: "엄마" },
  });
  const trip = await prisma.trip.create({
    data: {
      familyId: family.id,
      name: "제주",
      startDate: new Date("2027-03-01"),
      endDate: new Date("2027-03-04"),
      destinationName: "제주",
      timeZone: "Asia/Seoul",
      ...(coords ? { destinationLat: 33.5, destinationLng: 126.53 } : {}),
    },
  });
  return { user, trip };
}

describe("여행 날씨 API", () => {
  test("현재 날씨와 여행 기간 안의 예보만 준다", async () => {
    const { user, trip } = await setup(true);
    const res = await app.inject({
      url: `/api/trips/${trip.id}/weather`,
      headers: { "x-test-user": user.id },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ available: true, current: { tempC: 14 } });
    expect(res.json().daily.map((d: { date: string }) => d.date)).toEqual(["2027-03-01"]);
  });

  test("좌표가 없거나 키가 없으면 이유와 함께 날씨 없음", async () => {
    const a = await setup(false);
    const res = await app.inject({
      url: `/api/trips/${a.trip.id}/weather`,
      headers: { "x-test-user": a.user.id },
    });
    expect(res.json()).toEqual({ available: false, reason: "no_location" });

    await prisma.trip.update({
      where: { id: a.trip.id },
      data: { destinationLat: 33.5, destinationLng: 126.53 },
    });
    const res2 = await noKeyApp.inject({
      url: `/api/trips/${a.trip.id}/weather`,
      headers: { "x-test-user": a.user.id },
    });
    expect(res2.json()).toEqual({ available: false, reason: "not_configured" });
  });

  test("다른 가족의 여행은 404", async () => {
    const { trip } = await setup(true);
    const other = await prisma.family.create({ data: { name: "이씨네" } });
    const lee = await prisma.appUser.create({
      data: { familyId: other.id, cognitoSub: "l", email: "l@example.com", displayName: "이" },
    });
    const res = await app.inject({
      url: `/api/trips/${trip.id}/weather`,
      headers: { "x-test-user": lee.id },
    });
    expect(res.statusCode).toBe(404);
  });
});
