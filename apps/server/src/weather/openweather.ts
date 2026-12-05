import type { CurrentWeather, DailyWeather, WeatherKind } from "@travel/shared";
import { z } from "zod";

/*
 * OpenWeather 무료 플랜 API로 여행지 날씨를 가져온다.
 * - 현재 날씨: GET /data/2.5/weather?lat&lon&appid&units=metric&lang=kr
 * - 예보:     GET /data/2.5/forecast?lat&lon&appid&units=metric&lang=kr  (5일, 3시간 간격)
 * 예보는 여행지 시간대의 날짜별로 묶어 최고·최저·대표 날씨·최대 강수 확률로 만든다.
 * 같은 좌표는 잠시 캐시해 호출 수를 줄인다. 키를 브라우저에 보내지 않는다.
 */

const BASE = "https://api.openweathermap.org/data/2.5";

const conditionSchema = z.object({ id: z.number(), description: z.string() });

const currentResponse = z.object({
  weather: z.array(conditionSchema).min(1),
  main: z.object({ temp: z.number(), feels_like: z.number() }),
});

const forecastResponse = z.object({
  list: z.array(
    z.object({
      dt: z.number(),
      main: z.object({ temp_min: z.number(), temp_max: z.number() }),
      weather: z.array(conditionSchema).min(1),
      pop: z.number().optional(),
    }),
  ),
});

export type WeatherReport = { current: CurrentWeather; daily: DailyWeather[] };

export type WeatherClientOptions = {
  apiKey: string;
  fetch?: typeof fetch;
  /** 캐시 유지 시간 (기본 10분) */
  ttlMs?: number;
  timeoutMs?: number;
  now?: () => number;
};

export type WeatherClient = {
  /** 좌표의 현재 날씨와 시간대 기준 날짜별 예보. 실패하면 null. */
  get(lat: number, lon: number, timeZone: string): Promise<WeatherReport | null>;
};

export function createWeatherClient(options: WeatherClientOptions): WeatherClient {
  const doFetch = options.fetch ?? fetch;
  const ttlMs = options.ttlMs ?? 10 * 60_000;
  const timeoutMs = options.timeoutMs ?? 5_000;
  const now = options.now ?? Date.now;
  const cache = new Map<string, { at: number; value: Promise<WeatherReport | null> }>();

  async function call<T>(path: string, lat: number, lon: number, schema: z.ZodType<T>): Promise<T> {
    const url = new URL(`${BASE}/${path}`);
    url.search = new URLSearchParams({
      lat: String(lat),
      lon: String(lon),
      appid: options.apiKey,
      units: "metric",
      lang: "kr",
    }).toString();
    const res = await doFetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) throw new Error(`OpenWeather ${path} ${res.status}`);
    return schema.parse(await res.json());
  }

  async function load(lat: number, lon: number, timeZone: string): Promise<WeatherReport | null> {
    try {
      const [current, forecast] = await Promise.all([
        call("weather", lat, lon, currentResponse),
        call("forecast", lat, lon, forecastResponse),
      ]);
      const c = current.weather[0];
      return {
        current: {
          kind: weatherKind(c?.id ?? 800),
          description: c?.description ?? "",
          tempC: round1(current.main.temp),
          feelsLikeC: round1(current.main.feels_like),
        },
        daily: groupDaily(forecast.list, timeZone),
      };
    } catch {
      return null;
    }
  }

  return {
    get(lat, lon, timeZone) {
      // 소수 둘째 자리(약 1km)로 묶어 캐시한다
      const key = `${lat.toFixed(2)},${lon.toFixed(2)},${timeZone}`;
      const hit = cache.get(key);
      if (hit && now() - hit.at < ttlMs) return hit.value;
      const value = load(lat, lon, timeZone);
      cache.set(key, { at: now(), value });
      // 실패는 캐시하지 않는다
      void value.then((v) => {
        if (v === null && cache.get(key)?.value === value) cache.delete(key);
      });
      return value;
    },
  };
}

/** OpenWeather 날씨 코드 → 화면용 분류 (https://openweathermap.org/weather-conditions) */
export function weatherKind(id: number): WeatherKind {
  if (id >= 200 && id < 300) return "thunder";
  if (id >= 300 && id < 600) return "rain";
  if (id >= 600 && id < 700) return "snow";
  if (id >= 700 && id < 800) return "fog";
  if (id === 800) return "clear";
  if (id === 801 || id === 802) return "partly";
  return "cloudy";
}

type ForecastEntry = z.infer<typeof forecastResponse>["list"][number];

/** 3시간 예보를 여행지 현지 날짜별로 묶는다. 대표 날씨는 현지 정오에 가장 가까운 예보. */
export function groupDaily(list: ForecastEntry[], timeZone: string): DailyWeather[] {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  });
  const days = new Map<string, { entries: { e: ForecastEntry; hour: number }[] }>();
  for (const e of list) {
    const p = Object.fromEntries(
      fmt.formatToParts(new Date(e.dt * 1000)).map((x) => [x.type, x.value]),
    );
    const date = `${p.year}-${p.month}-${p.day}`;
    const day = days.get(date) ?? { entries: [] };
    day.entries.push({ e, hour: Number(p.hour) });
    days.set(date, day);
  }
  return [...days.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, { entries }]) => {
      const noon = entries.reduce((best, x) =>
        Math.abs(x.hour - 12) < Math.abs(best.hour - 12) ? x : best,
      );
      const c = noon.e.weather[0];
      return {
        date,
        kind: weatherKind(c?.id ?? 800),
        description: c?.description ?? "",
        highC: round1(Math.max(...entries.map((x) => x.e.main.temp_max))),
        lowC: round1(Math.min(...entries.map((x) => x.e.main.temp_min))),
        pop: Math.max(0, ...entries.map((x) => x.e.pop ?? 0)),
      };
    });
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
