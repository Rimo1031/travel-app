import type { FastifyReply, FastifyRequest } from "fastify";
import { env } from "../config/env.ts";
import { prisma } from "../db/index.ts";
import { type FamilyScope, loadScope } from "./scope.ts";

/**
 * 요청에서 '서버가 검증한' 사용자 ID를 찾는다. 없으면 null.
 * 지금은 개발용 임시 로그인뿐이고, Cognito 세션 검증이 생기면 이 자리를 바꾼다.
 * 요청 본문·쿼리·경로 값을 읽지 않는다.
 */
export type ResolveUserId = (request: FastifyRequest) => Promise<string | null>;

/** 기본 해석기: DEV_AUTH_USER_EMAIL이 있으면 그 사용자(개발 전용), 없으면 아무도 아님. */
export const resolveUserIdFromEnv: ResolveUserId = async () => {
  if (!env.DEV_AUTH_USER_EMAIL) return null;
  const user = await prisma.appUser.findUnique({
    where: { email: env.DEV_AUTH_USER_EMAIL },
    select: { id: true },
  });
  return user?.id ?? null;
};

declare module "fastify" {
  interface FastifyRequest {
    familyScope?: FamilyScope;
  }
}

/** 보호된 라우트의 preHandler. 로그인하지 않았으면 401로 끝낸다. */
export function authenticate(resolveUserId: ResolveUserId) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const userId = await resolveUserId(request);
    const scope = userId ? await loadScope(userId) : null;
    if (!scope) {
      return reply.code(401).send({ error: "unauthorized", message: "로그인이 필요해요" });
    }
    request.familyScope = scope;
  };
}

/** authenticate를 거친 라우트에서 범위를 꺼낸다. */
export function scopeOf(request: FastifyRequest): FamilyScope {
  if (!request.familyScope)
    throw new Error("authenticate preHandler가 없는 라우트에서 scopeOf를 불렀다");
  return request.familyScope;
}
