// weather 모듈: 외부 날씨 API(Google Maps Platform Weather API). DB에 접근하지 않는다.
import { env } from "../config/env.ts";
import { createWeatherClient, type WeatherClient } from "./google-weather.ts";

export { createWeatherClient, type WeatherClient, weatherKind } from "./google-weather.ts";

/** GOOGLE_MAPS_API_KEY로 만든 기본 클라이언트(장소 검색과 같은 키). 키가 없으면 null. */
export const defaultWeatherClient: WeatherClient | null = env.GOOGLE_MAPS_API_KEY
  ? createWeatherClient({ apiKey: env.GOOGLE_MAPS_API_KEY })
  : null;
