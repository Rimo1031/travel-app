import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { buildApp } from "../src/app.ts";
import { disconnectDb, prisma } from "../src/db/index.ts";
import { createWeatherClient, type WeatherClient, weatherKind } from "../src/weather/index.ts";

/* ── Google Weather 응답 모양의 가짜 ───────────────────────────── */

const ymd = (date: string) => {
  const [year, month, day] = date.split("-").map(Number);
  return { year, month, day };
};
const cond = (type: string, text: string) => ({ type, description: { text, languageCode: "ko" } });
const deg = (degrees: number) => ({ degrees, unit: "CELSIUS" });

const current = {
  weatherCondition: cond("RAIN", "비"),
  temperature: deg(22),
  feelsLikeTemperature: deg(21),
};

/** 파리처럼 일별 예보에 상태·강수 확률이 다 있는 응답 */
const fullDays = {
  forecastDays: [
    {
      displayDate: ymd("2027-03-01"),
      daytimeForecast: {
        weatherCondition: cond("CLEAR", "맑음"),
        precipitation: { probability: { percent: 10 } },
      },
      nighttimeForecast: {
        weatherCondition: cond("CLOUDY", "흐림"),
        precipitation: { probability: { percent: 40 } },
      },
      maxTemperature: deg(13),
      minTemperature: deg(6),
    },
    {
      displayDate: ymd("2027-03-02"),
      daytimeForecast: {
        weatherCondition: cond("LIGHT_RAIN", "약한 비"),
        precipitation: { probability: { percent: 70 } },
      },
      maxTemperature: deg(11),
      minTemperature: deg(5),
    },
  ],
};

/** 한국·일본처럼 일별 예보에 기온만 있는 응답 */
const tempOnlyDays = {
  forecastDays: ["2027-03-01", "2027-03-02", "2027-03-03"].map((d, i) => ({
    displayDate: ymd(d),
    maxTemperature: deg(20 - i),
    minTemperature: deg(10 - i),
  })),
};

/** 시간별 예보 2페이지 (3월 1일 09·12·23시 / 3월 2일 12시, 3월 3일 12시) */
const hourPages = [
  {
    forecastHours: [
      {
        displayDateTime: { ...ymd("2027-03-01"), hours: 9 },
        weatherCondition: cond("CLEAR", "맑음"),
        precipitation: { probability: { percent: 0 } },
      },
      {
        displayDateTime: { ...ymd("2027-03-01"), hours: 12 },
        weatherCondition: cond("RAIN_SHOWERS", "소나기"),
        precipitation: { probability: { percent: 60 } },
      },
      {
        displayDateTime: { ...ymd("2027-03-01"), hours: 23 },
        weatherCondition: cond("CLOUDY", "흐림"),
        precipitation: { probability: { percent: 20 } },
      },
    ],
    nextPageToken: "p2",
  },
  {
    forecastHours: [
      {
        displayDateTime: { ...ymd("2027-03-02"), hours: 12 },
        weatherCondition: cond("PARTLY_CLOUDY", "구름 조금"),
        precipitation: { probability: { percent: 10 } },
      },
      {
        displayDateTime: { ...ymd("2027-03-03"), hours: 12 },
        weatherCondition: cond("SNOW", "눈"),
        precipitation: { probability: { percent: 90 } },
      },
    ],
  },
];

function fakeFetch(days: unknown, opts: { fail?: boolean } = {}) {
  const calls: URL[] = [];
  const f = (async (input: URL | string | Request) => {
    const url = new URL(String(input));
    calls.push(url);
    if (opts.fail) return new Response("{}", { status: 403 });
    if (url.pathname.endsWith("currentConditions:lookup")) return Response.json(current);
    if (url.pathname.endsWith("forecast/days:lookup")) return Response.json(days);
    return Response.json(url.searchParams.get("pageToken") === "p2" ? hourPages[1] : hourPages[0]);
  }) as typeof fetch;
  return { f, calls, paths: () => calls.map((u) => u.pathname.replace("/v1/", "")) };
}

describe("Google Weather 클라이언트", () => {
  test("일별 예보에 상태가 있으면 그대로 쓰고 시간별은 부르지 않는다", async () => {
    const { f, calls, paths } = fakeFetch(fullDays);
    const report = await createWeatherClient({ apiKey: "K", fetch: f }).get(48.85, 2.35);

    expect(report?.current).toEqual({ kind: "rain", description: "비", tempC: 22, feelsLikeC: 21 });
    expect(report?.daily).toEqual([
      { date: "2027-03-01", kind: "clear", description: "맑음", highC: 13, lowC: 6, pop: 0.4 },
      { date: "2027-03-02", kind: "rain", description: "약한 비", highC: 11, lowC: 5, pop: 0.7 },
    ]);
    expect(paths().sort()).toEqual(["currentConditions:lookup", "forecast/days:lookup"]);
    const daysCall = calls.find((u) => u.pathname.endsWith("days:lookup"));
    expect(daysCall?.searchParams.get("languageCode")).toBe("ko");
    expect(daysCall?.searchParams.get("days")).toBe("10");
  });

  test("한국·일본처럼 기온만 오면 시간별 예보(여러 페이지)로 상태·강수 확률을 채운다", async () => {
    const { f, paths } = fakeFetch(tempOnlyDays);
    const report = await createWeatherClient({ apiKey: "K", fetch: f }).get(33.5, 126.53);

    expect(report?.daily).toEqual([
      { date: "2027-03-01", kind: "rain", description: "소나기", highC: 20, lowC: 10, pop: 0.6 },
      {
        date: "2027-03-02",
        kind: "partly",
        description: "구름 조금",
        highC: 19,
        lowC: 9,
        pop: 0.1,
      },
      { date: "2027-03-03", kind: "snow", description: "눈", highC: 18, lowC: 8, pop: 0.9 },
    ]);
    expect(paths().filter((p) => p === "forecast/hours:lookup")).toHaveLength(2);
  });

  test("throughDate까지만: 그 뒤 날짜는 빼고 시간별 예보도 거기서 멈춘다", async () => {
    const { f, paths } = fakeFetch(tempOnlyDays);
    const report = await createWeatherClient({ apiKey: "K", fetch: f }).get(33.5, 126.53, {
      throughDate: "2027-03-01",
    });
    expect(report?.daily.map((d) => d.date)).toEqual(["2027-03-01"]);
    expect(paths().filter((p) => p === "forecast/hours:lookup")).toHaveLength(1);
  });

  test("같은 좌표는 캐시하고, 실패는 null이며 캐시하지 않는다", async () => {
    const ok = fakeFetch(fullDays);
    const client = createWeatherClient({ apiKey: "K", fetch: ok.f });
    await client.get(33.4996, 126.5312);
    await client.get(33.4999, 126.5309);
    expect(ok.calls).toHaveLength(2);

    const bad = fakeFetch(fullDays, { fail: true });
    const failing = createWeatherClient({ apiKey: "K", fetch: bad.f });
    expect(await failing.get(1, 1)).toBeNull();
    await new Promise((r) => setTimeout(r, 0));
    expect(await failing.get(1, 1)).toBeNull();
    expect(bad.calls).toHaveLength(4);
  });

  test("시간대: 현재 날씨 응답의 timeZone.id, 성공한 값은 캐시, 실패하면 null", async () => {
    const calls: URL[] = [];
    let fail = false;
    const f = (async (input: URL | string | Request) => {
      calls.push(new URL(String(input)));
      if (fail) return new Response("{}", { status: 404 });
      return Response.json({ ...current, timeZone: { id: "Asia/Tokyo" } });
    }) as typeof fetch;
    const client = createWeatherClient({ apiKey: "K", fetch: f });
    expect(await client.timeZone(35.0116, 135.7681)).toBe("Asia/Tokyo");
    expect(await client.timeZone(35.0119, 135.7679)).toBe("Asia/Tokyo");
    expect(calls).toHaveLength(1);
    fail = true;
    expect(await client.timeZone(31.23, 121.47)).toBeNull();
  });

  test.each([
    ["THUNDERSTORM", "thunder"],
    ["LIGHT_THUNDERSTORM_RAIN", "thunder"],
    ["HEAVY_SNOW", "snow"],
    ["HAIL_SHOWERS", "snow"],
    ["RAIN_AND_SNOW", "snow"],
    ["CHANCE_OF_SHOWERS", "rain"],
    ["LIGHT_RAIN", "rain"],
    ["CLEAR", "clear"],
    ["MOSTLY_CLEAR", "clear"],
    ["PARTLY_CLOUDY", "partly"],
    ["MOSTLY_CLOUDY", "cloudy"],
    ["CLOUDY", "cloudy"],
    ["WINDY", "cloudy"],
  ] as const)("날씨 상태 %s → %s", (type, kind) => {
    expect(weatherKind(type)).toBe(kind);
  });
});

/* ── 시간별(3시간 단위) ────────────────────────────────────────── */

/** 3월 1일 22·23시 / 3월 2일 0~23시(매시) / 3월 3일 0시 — 두 페이지로 나눠 온다 */
const hourly = (date: string, hours: number, temp: number, type = "CLEAR", pop = 0) => ({
  displayDateTime: { ...ymd(date), hours },
  weatherCondition: cond(type, type === "RAIN" ? "비" : "맑음"),
  temperature: deg(temp),
  precipitation: { probability: { percent: pop } },
});
const dayHourPages = [
  {
    forecastHours: [
      hourly("2027-03-01", 22, 8),
      hourly("2027-03-01", 23, 8),
      ...Array.from({ length: 12 }, (_, h) => hourly("2027-03-02", h, 5 + h)),
    ],
    nextPageToken: "p2",
  },
  {
    forecastHours: [
      ...Array.from({ length: 12 }, (_, i) =>
        hourly("2027-03-02", 12 + i, 17 - i, i === 3 ? "RAIN" : "CLEAR", i === 3 ? 70 : 10),
      ),
      hourly("2027-03-03", 0, 4),
    ],
    nextPageToken: "p3",
  },
  { forecastHours: [hourly("2027-03-03", 1, 4)] },
];

function fakeHourFetch(opts: { fail?: boolean } = {}) {
  const calls: URL[] = [];
  const f = (async (input: URL | string | Request) => {
    const url = new URL(String(input));
    calls.push(url);
    if (opts.fail) return new Response("{}", { status: 500 });
    const page = { p2: 1, p3: 2 }[url.searchParams.get("pageToken") ?? ""] ?? 0;
    return Response.json(dayHourPages[page]);
  }) as typeof fetch;
  return { f, calls };
}

describe("시간별 날씨 (3시간 단위)", () => {
  test("그 날짜의 00·03·…·21시만, 그날을 지나면 다음 페이지는 받지 않는다", async () => {
    const { f, calls } = fakeHourFetch();
    const client = createWeatherClient({ apiKey: "k", fetch: f });
    const hours = await client.hourly(33.5, 126.5, "2027-03-02");
    expect(hours?.map((h) => [h.time, h.tempC])).toEqual([
      ["00:00", 5],
      ["03:00", 8],
      ["06:00", 11],
      ["09:00", 14],
      ["12:00", 17],
      ["15:00", 14],
      ["18:00", 11],
      ["21:00", 8],
    ]);
    expect(hours?.[5]).toEqual({
      time: "15:00",
      kind: "rain",
      description: "비",
      tempC: 14,
      pop: 0.7,
    });
    expect(calls).toHaveLength(2);
    expect(calls[0]?.pathname).toBe("/v1/forecast/hours:lookup");
  });

  test("1시간 단위도: 그날의 매 시간", async () => {
    const { f } = fakeHourFetch();
    const client = createWeatherClient({ apiKey: "k", fetch: f });
    const hours = await client.hourly(33.5, 126.5, "2027-03-02", 1);
    expect(hours?.map((h) => h.time)).toEqual(
      Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, "0")}:00`),
    );
    // 단위가 다르면 따로 캐시한다
    expect(await client.hourly(33.5, 126.5, "2027-03-02", 3)).toHaveLength(8);
  });

  test("예보 범위 밖이면 빈 목록, 같은 날짜는 캐시, 실패는 null이며 캐시하지 않는다", async () => {
    const ok = fakeHourFetch();
    const client = createWeatherClient({ apiKey: "k", fetch: ok.f });
    expect(await client.hourly(33.5, 126.5, "2027-03-20")).toEqual([]);
    await client.hourly(33.5, 126.5, "2027-03-02");
    const before = ok.calls.length;
    await client.hourly(33.5, 126.5, "2027-03-02");
    expect(ok.calls.length).toBe(before);

    const bad = fakeHourFetch({ fail: true });
    const failing = createWeatherClient({ apiKey: "k", fetch: bad.f });
    expect(await failing.hourly(33.5, 126.5, "2027-03-02")).toBeNull();
    await failing.hourly(33.5, 126.5, "2027-03-02");
    expect(bad.calls).toHaveLength(2);
  });
});

/* ── /api/trips/:id/weather ─────────────────────────────────────── */

const fakeWeather: WeatherClient = {
  timeZone: async () => "Asia/Seoul",
  hourly: async (_lat, _lng, date, step = 3) =>
    date !== "2027-03-02"
      ? []
      : step === 1
        ? [
            { time: "09:00", kind: "clear", description: "맑음", tempC: 12, pop: 0.1 },
            { time: "10:00", kind: "clear", description: "맑음", tempC: 13, pop: 0.1 },
          ]
        : [{ time: "09:00", kind: "clear", description: "맑음", tempC: 12, pop: 0.1 }],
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
    data: { familyId: family.id, googleSub: "s", email: "a@example.com", displayName: "엄마" },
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
      data: { familyId: other.id, googleSub: "l", email: "l@example.com", displayName: "이" },
    });
    const res = await app.inject({
      url: `/api/trips/${trip.id}/weather`,
      headers: { "x-test-user": lee.id },
    });
    expect(res.statusCode).toBe(404);
  });
});

describe("시간별 날씨 API", () => {
  test("여행 기간 안의 날짜를 3시간 단위로, 기간 밖은 400, 다른 가족은 404", async () => {
    const { user, trip } = await setup(true);
    const h = { "x-test-user": user.id };
    const res = await app.inject({
      url: `/api/trips/${trip.id}/weather/hourly?date=2027-03-02`,
      headers: h,
    });
    expect(res.json()).toEqual({
      available: true,
      date: "2027-03-02",
      hours: [{ time: "09:00", kind: "clear", description: "맑음", tempC: 12, pop: 0.1 }],
    });
    // step=1이면 1시간 단위, 1·3 말고는 400
    const byHour = await app.inject({
      url: `/api/trips/${trip.id}/weather/hourly?date=2027-03-02&step=1`,
      headers: h,
    });
    expect(byHour.json().hours.map((x: { time: string }) => x.time)).toEqual(["09:00", "10:00"]);
    expect(
      (
        await app.inject({
          url: `/api/trips/${trip.id}/weather/hourly?date=2027-03-02&step=2`,
          headers: h,
        })
      ).statusCode,
    ).toBe(400);
    expect(
      (
        await app.inject({
          url: `/api/trips/${trip.id}/weather/hourly?date=2027-03-09`,
          headers: h,
        })
      ).statusCode,
    ).toBe(400);
    expect(
      (await app.inject({ url: `/api/trips/${trip.id}/weather/hourly?date=nope`, headers: h }))
        .statusCode,
    ).toBe(400);

    const other = await prisma.family.create({ data: { name: "이씨네" } });
    const lee = await prisma.appUser.create({
      data: { familyId: other.id, googleSub: "l", email: "l@example.com", displayName: "이" },
    });
    expect(
      (
        await app.inject({
          url: `/api/trips/${trip.id}/weather/hourly?date=2027-03-02`,
          headers: { "x-test-user": lee.id },
        })
      ).statusCode,
    ).toBe(404);
  });

  test("좌표가 없거나 키가 없으면 이유와 함께 날씨 없음", async () => {
    const noCoords = await setup(false);
    const url = (id: string) => `/api/trips/${id}/weather/hourly?date=2027-03-02`;
    expect(
      (
        await app.inject({
          url: url(noCoords.trip.id),
          headers: { "x-test-user": noCoords.user.id },
        })
      ).json(),
    ).toEqual({ available: false, reason: "no_location" });

    await prisma.$executeRaw`TRUNCATE TABLE "family" CASCADE`;
    const withCoords = await setup(true);
    expect(
      (
        await noKeyApp.inject({
          url: url(withCoords.trip.id),
          headers: { "x-test-user": withCoords.user.id },
        })
      ).json(),
    ).toEqual({ available: false, reason: "not_configured" });
  });
});
