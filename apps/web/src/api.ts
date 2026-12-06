import { type HealthResponse, healthResponseSchema } from "@travel/shared";

/** API가 2xx가 아닌 응답을 줬을 때. status로 401(로그인 필요)·404 등을 구분한다. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** GET 요청 후 응답을 zod 스키마로 검증해 돌려준다. */
export async function apiGet<T>(path: string, schema: { parse(value: unknown): T }): Promise<T> {
  const res = await fetch(path, { headers: { accept: "application/json" } });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as {
      error?: string;
      message?: string;
    } | null;
    throw new ApiError(
      res.status,
      body?.error ?? "http_error",
      body?.message ?? `요청 실패 (${res.status})`,
    );
  }
  return schema.parse(await res.json());
}

export async function fetchHealth(): Promise<HealthResponse> {
  return apiGet("/api/health", healthResponseSchema);
}

/** POST·PUT·PATCH·DELETE. 204면 schema 없이 undefined. */
export async function apiSend<T = undefined>(
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
  schema?: { parse(value: unknown): T },
): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: {
      accept: "application/json",
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => null)) as { error?: string; message?: string } | null;
    throw new ApiError(
      res.status,
      err?.error ?? "http_error",
      err?.message ?? `요청 실패 (${res.status})`,
    );
  }
  if (res.status === 204 || !schema) return undefined as T;
  return schema.parse(await res.json());
}
