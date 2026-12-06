import { randomBytes } from "node:crypto";
import fastifyCookie from "@fastify/cookie";
import Fastify, { type FastifyServerOptions } from "fastify";
import {
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from "fastify-type-provider-zod";
import {
  createGoogleOidc,
  createSessionResolver,
  type GoogleOidc,
  type ResolveUserId,
} from "./auth/index.ts";
import { env } from "./config/env.ts";
import { type DaySummarizer, defaultDaySummarizer } from "./day-summaries/index.ts";
import { defaultFxClient, type FxClient } from "./fx/index.ts";
import { defaultPlaceDescriber, type PlaceDescriber } from "./place-descriptions/index.ts";
import { defaultPlacesClient, type PlacesClient } from "./places/index.ts";
import { authRoutes } from "./routes/auth.ts";
import { healthRoutes } from "./routes/health.ts";
import { placeRoutes } from "./routes/places.ts";
import { tripRoutes } from "./routes/trips.ts";
import { defaultWeatherClient, type WeatherClient } from "./weather/index.ts";

export type AppDeps = {
  /** 요청에서 검증된 사용자 ID를 찾는 방법. 기본은 세션 쿠키(+개발 전용 임시 로그인). */
  resolveUserId?: ResolveUserId;
  /** Google 로그인. 기본은 GOOGLE_CLIENT_ID/SECRET로 만든 것, 없으면 null(로그인 꺼짐). */
  google?: GoogleOidc | null;
  /** 쿠키 서명 키. 기본은 SESSION_SECRET, 없으면 프로세스마다 임의 값(개발용). */
  sessionSecret?: string;
  /** 날씨 클라이언트. 테스트는 가짜를, null이면 날씨 없음. 기본은 GOOGLE_MAPS_API_KEY로 만든 것. */
  weather?: WeatherClient | null;
  /** 장소 검색. 테스트는 가짜를, null이면 글자 입력만. 기본은 GOOGLE_MAPS_API_KEY로 만든 것. */
  places?: PlacesClient | null;
  /** 지도 표시 설정. 기본은 GOOGLE_MAPS_BROWSER_KEY·GOOGLE_MAPS_MAP_ID. */
  maps?: { browserKey?: string; mapId?: string };
  /** 자동 환율. 테스트는 가짜를. 기본은 ExchangeRate-API 공개 엔드포인트. */
  fx?: FxClient;
  /** 구글 지도 짧은 링크를 풀 때 쓰는 fetch (테스트용). 기본은 전역 fetch. */
  linkFetch?: typeof fetch;
  /**
   * 일정에 장소를 넣으면 장소 설명을 AI로 만든다. null이면 만들지 않는다.
   * 기본은 OPENAI_API_KEY로 만든 것 (테스트 환경에서는 실제 API를 부르지 않게 null).
   */
  placeDescriber?: PlaceDescriber | null;
  /** 하루 일정 AI 요약. null이면 요약 없이. 기본은 OPENAI_API_KEY로 만든 것 (테스트 환경에서는 null) */
  daySummarizer?: DaySummarizer | null;
};

export function buildApp(options: FastifyServerOptions = {}, deps: AppDeps = {}) {
  const app = Fastify(options).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  app.register(fastifyCookie, {
    secret: deps.sessionSecret ?? env.SESSION_SECRET ?? randomBytes(32).toString("base64"),
  });

  const resolveUserId = deps.resolveUserId ?? createSessionResolver(env.DEV_AUTH_USER_EMAIL);
  const cookies = { secure: env.PUBLIC_BASE_URL.startsWith("https://") };
  const google =
    deps.google !== undefined
      ? deps.google
      : env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
        ? createGoogleOidc({
            clientId: env.GOOGLE_CLIENT_ID,
            clientSecret: env.GOOGLE_CLIENT_SECRET,
            redirectUri: `${env.PUBLIC_BASE_URL}/api/auth/callback`,
          })
        : null;

  app.register(healthRoutes, { prefix: "/api" });
  app.register(authRoutes({ google, resolveUserId, cookies, publicBaseUrl: env.PUBLIC_BASE_URL }), {
    prefix: "/api",
  });
  const placeDescriber =
    deps.placeDescriber !== undefined
      ? deps.placeDescriber
      : env.NODE_ENV === "test"
        ? null
        : defaultPlaceDescriber(app.log);
  const daySummarizer =
    deps.daySummarizer !== undefined
      ? deps.daySummarizer
      : env.NODE_ENV === "test"
        ? null
        : defaultDaySummarizer(app.log);

  app.register(
    tripRoutes({
      resolveUserId,
      weather: deps.weather === undefined ? defaultWeatherClient : deps.weather,
      fx: deps.fx ?? defaultFxClient,
      placeDescriber,
      daySummarizer,
    }),
    { prefix: "/api" },
  );

  app.register(
    placeRoutes({
      resolveUserId,
      places: deps.places === undefined ? defaultPlacesClient : deps.places,
      weather: deps.weather === undefined ? defaultWeatherClient : deps.weather,
      maps: deps.maps ?? { browserKey: env.GOOGLE_MAPS_BROWSER_KEY, mapId: env.GOOGLE_MAPS_MAP_ID },
      linkFetch: deps.linkFetch,
    }),
    { prefix: "/api" },
  );

  return app;
}
