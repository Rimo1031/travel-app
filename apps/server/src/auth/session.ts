import type { FastifyReply, FastifyRequest } from "fastify";
import { prisma } from "../db/index.ts";
import { type FamilyScope, loadScope } from "./scope.ts";

/*
 * 세션: 서명된 httpOnly 쿠키에 "사용자ID.발급시각"을 담는다 (@fastify/cookie, SESSION_SECRET으로 서명).
 * 브라우저 스크립트는 읽을 수 없고, 바꾸면 서명 검증에서 걸린다. 30일 지나면 다시 로그인.
 */

export const SESSION_COOKIE = "tripin_session";
export const SESSION_MAX_AGE_S = 30 * 24 * 60 * 60;

export type CookieOptions = { secure: boolean };

export function setSession(
  reply: FastifyReply,
  userId: string,
  opts: CookieOptions,
  now = Date.now(),
) {
  reply.setCookie(SESSION_COOKIE, `${userId}.${now}`, {
    signed: true,
    httpOnly: true,
    sameSite: "lax",
    secure: opts.secure,
    path: "/",
    maxAge: SESSION_MAX_AGE_S,
  });
}

export function clearSession(reply: FastifyReply, opts: CookieOptions) {
  reply.clearCookie(SESSION_COOKIE, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: opts.secure,
  });
}

/** 세션 쿠키에서 사용자 ID를 꺼낸다. 서명이 틀렸거나 기간이 지났으면 null. */
export function sessionUserId(request: FastifyRequest, now = Date.now()): string | null {
  const raw = request.cookies[SESSION_COOKIE];
  if (!raw) return null;
  const unsigned = request.unsignCookie(raw);
  if (!unsigned.valid || !unsigned.value) return null;
  const [userId, issuedAt] = unsigned.value.split(".");
  if (!userId || !issuedAt) return null;
  if (now - Number(issuedAt) > SESSION_MAX_AGE_S * 1000) return null;
  return userId;
}

/**
 * 요청에서 '서버가 검증한' 사용자 ID를 찾는다. 없으면 null.
 * 요청 본문·쿼리·경로 값을 읽지 않는다.
 */
export type ResolveUserId = (request: FastifyRequest) => Promise<string | null>;

/**
 * 기본 해석기: 세션 쿠키 → (개발 전용) DEV_AUTH_USER_EMAIL 사용자.
 * devUserEmail은 env 검증에서 production이면 설정할 수 없다.
 */
export function createSessionResolver(devUserEmail?: string): ResolveUserId {
  return async (request) => {
    const fromSession = sessionUserId(request);
    if (fromSession) return fromSession;
    if (!devUserEmail) return null;
    const user = await prisma.appUser.findUnique({
      where: { email: devUserEmail },
      select: { id: true },
    });
    return user?.id ?? null;
  };
}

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
  if (!request.familyScope) {
    throw new Error("authenticate preHandler가 없는 라우트에서 scopeOf를 불렀다");
  }
  return request.familyScope;
}
