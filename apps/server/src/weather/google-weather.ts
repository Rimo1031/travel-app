import type { CurrentWeather, DailyWeather, HourlyWeather, WeatherKind } from "@travel/shared";
import { z } from "zod";

/*
 * Google Maps Platform Weather API로 여행지 날씨를 가져온다 (키는 장소 검색과 같은 GOOGLE_MAPS_API_KEY).
 * - 현재:   GET https://weather.googleapis.com/v1/currentConditions:lookup
 * - 일별:   GET https://weather.googleapis.com/v1/forecast/days:lookup   (최대 10일, 현지 날짜 displayDate)
 * - 시간별: GET https://weather.googleapis.com/v1/forecast/hours:lookup  (24시간씩 페이지, 최대 240시간)
 * 한국·일본은 일별 예보에 날씨 상태·강수 확률이 없고 기온만 온다. 그런 날은 시간별 예보로 채운다
 * (현지 정오에 가장 가까운 시간의 상태, 그날 최대 강수 확률). 시간별은 필요한 날짜까지만 받는다.
 * 호출마다 과금되므로 같은 좌표는 잠시 캐시한다. 키를 브라우저에 보내지 않는다.
 */

const BASE = "https://weather.googleapis.com/v1";

const conditionSchema = z.object({
  type: z.string(),
  description: z.object({ text: z.string() }).optional(),
});
const degrees = z.object({ degrees: z.number() });
const precipitation = z
  .object({ probability: z.object({ percent: z.number() }).partial().optional() })
  .optional();
const ymd = z.object({ year: z.number(), month: z.number(), day: z.number() });

const timeZoneResponse = z.object({ timeZone: z.object({ id: z.string().min(1) }) });

const currentResponse = z.object({
  weatherCondition: conditionSchema,
  temperature: degrees,
  feelsLikeTemperature: degrees,
});

const part = z.object({ weatherCondition: conditionSchema.optional(), precipitation }).optional();
const daysResponse = z.object({
  forecastDays: z
    .array(
      z.object({
        displayDate: ymd,
        daytimeForecast: part,
        nighttimeForecast: part,
        maxTemperature: degrees.optional(),
        minTemperature: degrees.optional(),
      }),
    )
    .default([]),
});

const hoursResponse = z.object({
  forecastHours: z
    .array(
      z.object({
        displayDateTime: ymd.extend({ hours: z.number() }),
        weatherCondition: conditionSchema.optional(),
        temperature: degrees.optional(),
        precipitation,
      }),
    )
    .default([]),
  nextPageToken: z.string().optional(),
});

export type WeatherReport = { current: CurrentWeather; daily: DailyWeather[] };

export type WeatherClient = {
  /**
   * 좌표의 현재 날씨와 현지 날짜별 예보(오늘부터 최대 10일). throughDate까지만 필요하면 넘긴다
   * (시간별 예보를 그 날짜까지만 받는다). 실패하면 null.
   */
  get(lat: number, lng: number, opts?: { throughDate?: string }): Promise<WeatherReport | null>;
  /** 좌표의 IANA 시간대 (현재 날씨 응답의 timeZone.id). 지원하지 않는 지역이거나 실패하면 null. */
  timeZone(lat: number, lng: number): Promise<string | null>;
  /**
   * 좌표의 그 현지 날짜(date) 날씨를 stepHours(1 또는 3, 기본 3) 간격으로 (3이면 00·03·…·21시).
   * 예보가 있는 칸만 — 예보는 지금 시각부터라 오늘은 남은 시간만. 범위(약 240시간) 밖이면 빈 목록, 실패하면 null.
   */
  hourly(
    lat: number,
    lng: number,
    date: string,
    stepHours?: 1 | 3,
  ): Promise<HourlyWeather[] | null>;
};

export function createWeatherClient(options: {
  apiKey: string;
  fetch?: typeof fetch;
  /** 캐시 유지 시간 (기본 30분) */
  ttlMs?: number;
  timeoutMs?: number;
  now?: () => number;
}): WeatherClient {
  const doFetch = options.fetch ?? fetch;
  const ttlMs = options.ttlMs ?? 30 * 60_000;
  const timeoutMs = options.timeoutMs ?? 5_000;
  const now = options.now ?? Date.now;
  const cache = new Map<string, { at: number; value: Promise<WeatherReport | null> }>();
  const hourlyCache = new Map<string, { at: number; value: Promise<HourlyWeather[] | null> }>();

  async function call<T>(
    path: string,
    params: Record<string, string | number>,
    schema: z.ZodType<T>,
  ) {
    const url = new URL(`${BASE}/${path}`);
    url.search = new URLSearchParams({
      key: options.apiKey,
      languageCode: "ko",
      ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])),
    }).toString();
    const res = await doFetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) throw new Error(`Google Weather ${path} ${res.status}`);
    return schema.parse(await res.json());
  }

  async function load(
    lat: number,
    lng: number,
    throughDate?: string,
  ): Promise<WeatherReport | null> {
    const loc = { "location.latitude": lat, "location.longitude": lng };
    try {
      const [current, days] = await Promise.all([
        call("currentConditions:lookup", loc, currentResponse),
        call("forecast/days:lookup", { ...loc, days: 10, pageSize: 10 }, daysResponse),
      ]);

      const daily = days.forecastDays.flatMap((d) => {
        const date = isoDate(d.displayDate);
        if (throughDate && date > throughDate) return [];
        const cond = d.daytimeForecast?.weatherCondition ?? d.nighttimeForecast?.weatherCondition;
        const pops = [d.daytimeForecast, d.nighttimeForecast]
          .map((p) => p?.precipitation?.probability?.percent)
          .filter((p): p is number => p !== undefined);
        if (!d.maxTemperature || !d.minTemperature) return [];
        return [
          {
            date,
            cond,
            pop: pops.length ? Math.max(...pops) / 100 : undefined,
            highC: d.maxTemperature.degrees,
            lowC: d.minTemperature.degrees,
          },
        ];
      });

      // 상태·강수 확률이 없는 날(한국·일본)은 시간별 예보로 채운다
      const missing = daily.filter((d) => !d.cond || d.pop === undefined).map((d) => d.date);
      const hourly = missing.length ? await loadHourly(loc, missing.at(-1) as string) : new Map();

      return {
        current: {
          kind: weatherKind(current.weatherCondition.type),
          description: current.weatherCondition.description?.text ?? "",
          tempC: current.temperature.degrees,
          feelsLikeC: current.feelsLikeTemperature.degrees,
        },
        daily: daily.flatMap((d) => {
          const h = hourly.get(d.date);
          const cond = d.cond ?? h?.cond;
          if (!cond) return [];
          return [
            {
              date: d.date,
              kind: weatherKind(cond.type),
              description: cond.description?.text ?? "",
              highC: d.highC,
              lowC: d.lowC,
              pop: d.pop ?? h?.pop ?? 0,
            },
          ];
        }),
      };
    } catch {
      return null;
    }
  }

  /** 시간별 예보를 lastDate(현지 날짜)까지 받아 날짜별 대표 상태(정오에 가까운 시간)와 최대 강수 확률로 묶는다 */
  async function loadHourly(loc: Record<string, number>, lastDate: string) {
    const byDate = new Map<
      string,
      { cond?: z.infer<typeof conditionSchema>; hourDiff: number; pop: number }
    >();
    let pageToken: string | undefined;
    for (let page = 0; page < 10; page++) {
      const res = await call(
        "forecast/hours:lookup",
        { ...loc, hours: 240, ...(pageToken ? { pageToken } : {}) },
        hoursResponse,
      );
      let passed = false;
      for (const h of res.forecastHours) {
        const date = isoDate(h.displayDateTime);
        if (date > lastDate) {
          passed = true;
          continue;
        }
        // 마지막으로 필요한 날의 23시까지 받았으면 다음 페이지는 필요 없다
        if (date === lastDate && h.displayDateTime.hours === 23) passed = true;
        const cur = byDate.get(date) ?? { hourDiff: 99, pop: 0 };
        const diff = Math.abs(h.displayDateTime.hours - 12);
        if (h.weatherCondition && diff < cur.hourDiff) {
          cur.cond = h.weatherCondition;
          cur.hourDiff = diff;
        }
        cur.pop = Math.max(cur.pop, (h.precipitation?.probability?.percent ?? 0) / 100);
        byDate.set(date, cur);
      }
      pageToken = res.nextPageToken;
      if (passed || !pageToken) break;
    }
    return byDate;
  }

  /** 시간별 예보에서 그 날짜의 stepHours 간격 칸만 꺼낸다 (그날을 지나면 다음 페이지는 받지 않는다) */
  async function loadDayHours(lat: number, lng: number, date: string, stepHours: number) {
    const loc = { "location.latitude": lat, "location.longitude": lng };
    const out: HourlyWeather[] = [];
    try {
      let pageToken: string | undefined;
      for (let page = 0; page < 10; page++) {
        const res = await call(
          "forecast/hours:lookup",
          { ...loc, hours: 240, ...(pageToken ? { pageToken } : {}) },
          hoursResponse,
        );
        let passed = false;
        for (const h of res.forecastHours) {
          const d = isoDate(h.displayDateTime);
          if (d > date) {
            passed = true;
            continue;
          }
          const hour = h.displayDateTime.hours;
          if (d < date || hour % stepHours !== 0 || !h.weatherCondition || !h.temperature) continue;
          out.push({
            time: `${String(hour).padStart(2, "0")}:00`,
            kind: weatherKind(h.weatherCondition.type),
            description: h.weatherCondition.description?.text ?? "",
            tempC: h.temperature.degrees,
            pop: (h.precipitation?.probability?.percent ?? 0) / 100,
          });
        }
        pageToken = res.nextPageToken;
        if (passed || !pageToken) break;
      }
      return out;
    } catch {
      return null;
    }
  }

  const zoneCache = new Map<string, string>();

  return {
    async timeZone(lat, lng) {
      // 시간대는 바뀌지 않으니 성공한 값은 계속 캐시한다
      const key = `${lat.toFixed(2)},${lng.toFixed(2)}`;
      const hit = zoneCache.get(key);
      if (hit) return hit;
      try {
        const r = await call(
          "currentConditions:lookup",
          { "location.latitude": lat, "location.longitude": lng },
          timeZoneResponse,
        );
        zoneCache.set(key, r.timeZone.id);
        return r.timeZone.id;
      } catch {
        return null;
      }
    },

    hourly(lat, lng, date, stepHours = 3) {
      const key = `${lat.toFixed(2)},${lng.toFixed(2)},${date},${stepHours}`;
      const hit = hourlyCache.get(key);
      if (hit && now() - hit.at < ttlMs) return hit.value;
      const value = loadDayHours(lat, lng, date, stepHours);
      hourlyCache.set(key, { at: now(), value });
      void value.then((v) => {
        if (v === null && hourlyCache.get(key)?.value === value) hourlyCache.delete(key);
      });
      return value;
    },

    get(lat, lng, opts = {}) {
      // 소수 둘째 자리(약 1km)로 묶어 캐시한다
      const key = `${lat.toFixed(2)},${lng.toFixed(2)},${opts.throughDate ?? ""}`;
      const hit = cache.get(key);
      if (hit && now() - hit.at < ttlMs) return hit.value;
      const value = load(lat, lng, opts.throughDate);
      cache.set(key, { at: now(), value });
      // 실패는 캐시하지 않는다
      void value.then((v) => {
        if (v === null && cache.get(key)?.value === value) cache.delete(key);
      });
      return value;
    },
  };
}

/**
 * Google 날씨 상태 → 화면용 분류.
 * https://developers.google.com/maps/documentation/weather/reference/rest/v1/WeatherCondition
 */
export function weatherKind(type: string): WeatherKind {
  if (type.includes("THUNDER")) return "thunder";
  if (/SNOW|HAIL|SLEET/.test(type)) return "snow";
  if (/RAIN|SHOWER|DRIZZLE/.test(type)) return "rain";
  if (/FOG|HAZE|MIST|SMOKE|DUST/.test(type)) return "fog";
  if (type.includes("CLEAR")) return "clear";
  if (type === "PARTLY_CLOUDY") return "partly";
  return "cloudy";
}

function isoDate(d: { year: number; month: number; day: number }): string {
  return `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}`;
}
