import Fastify, { type FastifyServerOptions } from "fastify";
import {
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from "fastify-type-provider-zod";
import { type ResolveUserId, resolveUserIdFromEnv } from "./auth/index.ts";
import { healthRoutes } from "./routes/health.ts";
import { tripRoutes } from "./routes/trips.ts";

export type AppDeps = {
  /** 요청에서 검증된 사용자 ID를 찾는 방법. 테스트는 여기에 가짜를 넣는다. */
  resolveUserId?: ResolveUserId;
};

export function buildApp(options: FastifyServerOptions = {}, deps: AppDeps = {}) {
  const app = Fastify(options).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  app.register(healthRoutes, { prefix: "/api" });
  app.register(tripRoutes(deps.resolveUserId ?? resolveUserIdFromEnv), { prefix: "/api" });

  return app;
}
