import { healthResponseSchema } from "@travel/shared";
import { afterAll, expect, test } from "vitest";
import { buildApp } from "../src/app.ts";
import { disconnectDb } from "../src/db/index.ts";

afterAll(async () => {
  await disconnectDb();
});

test("GET /api/health는 서버와 DB 상태를 돌려준다", async () => {
  const app = buildApp();
  const res = await app.inject({ method: "GET", url: "/api/health" });
  await app.close();

  expect(res.statusCode).toBe(200);
  const body = healthResponseSchema.parse(res.json());
  expect(body).toMatchObject({ status: "ok", db: "ok" });
});
