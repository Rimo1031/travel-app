import { healthResponseSchema } from "@travel/shared";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { pingDb } from "../db/index.ts";

export const healthRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get("/health", { schema: { response: { 200: healthResponseSchema } } }, async () => ({
    status: "ok" as const,
    db: (await pingDb()) ? ("ok" as const) : ("error" as const),
    time: new Date().toISOString(),
  }));
};
