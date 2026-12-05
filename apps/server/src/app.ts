import Fastify, { type FastifyServerOptions } from "fastify";
import {
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from "fastify-type-provider-zod";
import { type ResolveUserId, resolveUserIdFromEnv } from "./auth/index.ts";
import { healthRoutes } from "./routes/health.ts";
import { tripRoutes } from "./routes/trips.ts";
import { defaultWeatherClient, type WeatherClient } from "./weather/index.ts";

export type AppDeps = {
  /** 요청에서 검증된 사용자 ID를 찾는 방법. 테스트는 여기에 가짜를 넣는다. */
  resolveUserId?: ResolveUserId;
  /** 날씨 클라이언트. 테스트는 가짜를, null이면 날씨 없음. 기본은 OPENWEATHER_API_KEY로 만든 것. */
  weather?: WeatherClient | null;
};

export function buildApp(options: FastifyServerOptions = {}, deps: AppDeps = {}) {
  const app = Fastify(options).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  app.register(healthRoutes, { prefix: "/api" });
  app.register(
    tripRoutes({
      resolveUserId: deps.resolveUserId ?? resolveUserIdFromEnv,
      weather: deps.weather === undefined ? defaultWeatherClient : deps.weather,
    }),
    { prefix: "/api" },
  );

  return app;
}
