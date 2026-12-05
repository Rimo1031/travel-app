// weather 모듈: 외부 날씨 API(OpenWeather). DB에 접근하지 않는다.
import { env } from "../config/env.ts";
import { createWeatherClient, type WeatherClient } from "./openweather.ts";

export { createWeatherClient, groupDaily, type WeatherClient, weatherKind } from "./openweather.ts";

/** 환경변수의 키로 만든 기본 클라이언트. 키가 없으면 null. */
export const defaultWeatherClient: WeatherClient | null = env.OPENWEATHER_API_KEY
  ? createWeatherClient({ apiKey: env.OPENWEATHER_API_KEY })
  : null;
