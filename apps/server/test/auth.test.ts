import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { buildApp } from "../src/app.ts";
import {
  completeLogin,
  createInvite,
  type GoogleIdentity,
  type GoogleOidc,
  INVITE_TTL_MS,
} from "../src/auth/index.ts";
import { disconnectDb, prisma } from "../src/db/index.ts";

/* ── 가짜 Google: 코드 → 신원. 실제 서명 검증은 google.ts가 jose로 한다. ── */

const identities = new Map<string, GoogleIdentity>();
let lastAuth: URL | null = null;
let lastExchange: { codeVerifier: string; nonce: string } | null = null;
const fakeGoogle: GoogleOidc = {
  authorizationUrl: (p) => {
    const u = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    u.search = new URLSearchParams({
      state: p.state,
      nonce: p.nonce,
      code_challenge: p.codeChallenge,
    }).toString();
    lastAuth = u;
    return u.toString();
  },
  exchange: async ({ code, codeVerifier, nonce }) => {
    lastExchange = { codeVerifier, nonce };
    const id = identities.get(code);
    if (!id) throw new Error("bad code");
    return id;
  },
};

const app = buildApp({}, { google: fakeGoogle, sessionSecret: "x".repeat(32), weather: null });

beforeAll(async () => {
  await app.ready();
});
beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE TABLE "family" CASCADE`;
  identities.clear();
  lastAuth = null;
});
afterAll(async () => {
  await app.close();
  await disconnectDb();
});

const mom: GoogleIdentity = {
  sub: "g-mom",
  email: "mom@gmail.com",
  emailVerified: true,
  name: "엄마",
  picture: "https://lh3.googleusercontent.com/a/mom",
};

/** /api/auth/login → 쿠키·state 받기 → Google이 돌려보낸 것처럼 /callback 호출 */
async function signIn(identity: GoogleIdentity, invite?: string) {
  const login = await app.inject({ url: `/api/auth/login${invite ? `?invite=${invite}` : ""}` });
  expect(login.statusCode).toBe(302);
  const flowCookie = login.cookies.find((c) => c.name === "tripin_oauth");
  const state = lastAuth?.searchParams.get("state") ?? "";
  identities.set("code-1", identity);
  const cb = await app.inject({
    url: `/api/auth/callback?code=code-1&state=${state}`,
    cookies: { tripin_oauth: flowCookie?.value ?? "" },
  });
  const session = cb.cookies.find((c) => c.name === "tripin_session" && c.value);
  return { location: cb.headers.location, session, login };
}

describe("Google 로그인 흐름", () => {
  test("로그인 시작은 state·nonce·PKCE를 담아 Google로 보낸다", async () => {
    const res = await app.inject({ url: "/api/auth/login" });
    expect(res.statusCode).toBe(302);
    expect(res.headers.location).toMatch(/^https:\/\/accounts\.google\.com\//);
    const cookie = res.cookies.find((c) => c.name === "tripin_oauth");
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Lax", path: "/api/auth" });
    expect(lastAuth?.searchParams.get("code_challenge")).toBeTruthy();
  });

  test("초대로 처음 로그인하면 그 가족에 합류하고, 세션으로 API를 쓴다", async () => {
    const family = await prisma.family.create({ data: { name: "김씨네" } });
    const { code } = await createInvite({ familyId: family.id, userId: null });

    const { location, session } = await signIn(mom, code);
    expect(location).toBe("/");
    expect(session).toMatchObject({ httpOnly: true, sameSite: "Lax", path: "/" });
    expect(lastExchange?.codeVerifier).toBeTruthy();

    const me = await app.inject({
      url: "/api/me",
      cookies: { tripin_session: session?.value ?? "" },
    });
    expect(me.json()).toMatchObject({
      email: "mom@gmail.com",
      displayName: "엄마",
      familyName: "김씨네",
    });

    const invite = await prisma.invite.findFirstOrThrow();
    expect(invite.usedAt).not.toBeNull();
  });

  test("초대 하나로 7일 동안 여러 사람이 합류한다 (마지막으로 쓴 사람을 기록)", async () => {
    const family = await prisma.family.create({ data: { name: "김씨네" } });
    const { code } = await createInvite({ familyId: family.id, userId: null });
    const dad: GoogleIdentity = {
      sub: "g-dad",
      email: "dad@gmail.com",
      emailVerified: true,
      name: "아빠",
      picture: null,
    };
    expect((await signIn(mom, code)).location).toBe("/");
    expect((await signIn(dad, code)).location).toBe("/");
    const members = await prisma.appUser.findMany({ where: { familyId: family.id } });
    expect(members.map((m) => m.displayName).sort()).toEqual(["아빠", "엄마"]);
    const invite = await prisma.invite.findFirstOrThrow();
    expect(invite.usedById).toBe(members.find((m) => m.displayName === "아빠")?.id);
  });

  test("이미 가입한 계정은 초대 없이 로그인된다", async () => {
    const family = await prisma.family.create({ data: { name: "김씨네" } });
    await prisma.appUser.create({
      data: {
        familyId: family.id,
        googleSub: "g-mom",
        email: "mom@gmail.com",
        displayName: "엄마",
      },
    });
    const { location, session } = await signIn(mom);
    expect(location).toBe("/");
    expect(session).toBeDefined();
  });

  test("초대 없는 새 계정은 not_invited, 세션 없음", async () => {
    const { location, session } = await signIn(mom);
    expect(location).toBe("/login?error=not_invited");
    expect(session).toBeUndefined();
  });

  test("만료된 초대·형식이 틀린 초대는 invite_invalid", async () => {
    const family = await prisma.family.create({ data: { name: "김씨네" } });
    const dad: GoogleIdentity = {
      sub: "g-dad",
      email: "dad@gmail.com",
      emailVerified: true,
      name: "아빠",
      picture: null,
    };
    const old = await createInvite(
      { familyId: family.id, userId: null },
      new Date(Date.now() - INVITE_TTL_MS - 1000),
    );
    expect((await signIn(dad, old.code)).location).toBe("/login?error=invite_invalid");

    const bad = await app.inject({ url: "/api/auth/login?invite=../../x" });
    expect(bad.headers.location).toBe("/login?error=invite_invalid");
  });

  test("state가 다르거나 로그인 쿠키가 없으면 failed, Google에서 취소하면 cancelled", async () => {
    const login = await app.inject({ url: "/api/auth/login" });
    const flow = login.cookies.find((c) => c.name === "tripin_oauth")?.value ?? "";
    identities.set("code-1", mom);

    const wrongState = await app.inject({
      url: "/api/auth/callback?code=code-1&state=forged",
      cookies: { tripin_oauth: flow },
    });
    expect(wrongState.headers.location).toBe("/login?error=failed");

    const noCookie = await app.inject({ url: "/api/auth/callback?code=code-1&state=x" });
    expect(noCookie.headers.location).toBe("/login?error=failed");

    const cancelled = await app.inject({ url: "/api/auth/callback?error=access_denied" });
    expect(cancelled.headers.location).toBe("/login?error=cancelled");
  });

  test("위조한 세션 쿠키는 401, 로그아웃하면 쿠키를 지운다", async () => {
    const family = await prisma.family.create({ data: { name: "김씨네" } });
    const user = await prisma.appUser.create({
      data: {
        familyId: family.id,
        googleSub: "g-mom",
        email: "mom@gmail.com",
        displayName: "엄마",
      },
    });
    const forged = await app.inject({
      url: "/api/me",
      cookies: { tripin_session: `${user.id}.${Date.now()}.forgedsig` },
    });
    expect(forged.statusCode).toBe(401);

    const out = await app.inject({ method: "POST", url: "/api/auth/logout" });
    expect(out.statusCode).toBe(204);
    expect(out.cookies.find((c) => c.name === "tripin_session")?.value).toBe("");
  });
});

describe("프로필·가족", () => {
  test("처음 로그인하면 프로필 사진을 저장하고, 사진이 바뀌면 다음 로그인 때 갱신한다", async () => {
    const family = await prisma.family.create({ data: { name: "김씨네" } });
    const { code } = await createInvite({ familyId: family.id, userId: null });
    const { session } = await signIn(mom, code);
    const me = await app.inject({
      url: "/api/me",
      cookies: { tripin_session: session?.value ?? "" },
    });
    expect(me.json().avatarUrl).toBe("https://lh3.googleusercontent.com/a/mom");

    await signIn({ ...mom, picture: "https://lh3.googleusercontent.com/a/mom-new" });
    const user = await prisma.appUser.findUniqueOrThrow({ where: { googleSub: "g-mom" } });
    expect(user.avatarUrl).toBe("https://lh3.googleusercontent.com/a/mom-new");
  });

  test("가족 정보: 구성원 목록(나 표시)과 이름 바꾸기, 다른 가족은 안 보인다", async () => {
    const kim = await prisma.family.create({ data: { name: "김씨네" } });
    const lee = await prisma.family.create({ data: { name: "이씨네" } });
    const { code } = await createInvite({ familyId: kim.id, userId: null });
    const { session } = await signIn(mom, code);
    await prisma.appUser.create({
      data: { familyId: kim.id, googleSub: "g-son", email: "son@gmail.com", displayName: "아들" },
    });
    await prisma.appUser.create({
      data: { familyId: lee.id, googleSub: "g-x", email: "x@gmail.com", displayName: "남" },
    });
    const cookies = { tripin_session: session?.value ?? "" };

    const res = await app.inject({ url: "/api/family", cookies });
    expect(res.json()).toMatchObject({
      name: "김씨네",
      members: [
        { displayName: "엄마", isMe: true, avatarUrl: "https://lh3.googleusercontent.com/a/mom" },
        { displayName: "아들", isMe: false, avatarUrl: null },
      ],
    });

    const renamed = await app.inject({
      method: "PATCH",
      url: "/api/family",
      cookies,
      payload: { name: "  우리집  " },
    });
    expect(renamed.json().name).toBe("우리집");
    expect((await prisma.family.findUniqueOrThrow({ where: { id: lee.id } })).name).toBe("이씨네");

    const empty = await app.inject({
      method: "PATCH",
      url: "/api/family",
      cookies,
      payload: { name: "  " },
    });
    expect(empty.statusCode).toBe(400);
    expect((await app.inject({ url: "/api/family" })).statusCode).toBe(401);
  });
});

describe("초대", () => {
  test("로그인한 구성원이 7일짜리 초대 링크를 만든다 (DB에는 해시만)", async () => {
    const family = await prisma.family.create({ data: { name: "김씨네" } });
    const { code } = await createInvite({ familyId: family.id, userId: null });
    const { session } = await signIn(mom, code);

    const res = await app.inject({
      method: "POST",
      url: "/api/invites",
      cookies: { tripin_session: session?.value ?? "" },
    });
    expect(res.statusCode).toBe(201);
    const { url, expiresAt } = res.json();
    const newCode = url.split("/invite/")[1];
    expect(url).toMatch(/\/invite\/[A-Za-z0-9_-]{22}$/);
    expect(Date.parse(expiresAt) - Date.now()).toBeGreaterThan(INVITE_TTL_MS - 60_000);
    const stored = await prisma.invite.findMany({ select: { codeHash: true } });
    expect(stored.some((i) => i.codeHash === newCode)).toBe(false);
  });

  test("로그인하지 않으면 초대를 만들 수 없다", async () => {
    const res = await app.inject({ method: "POST", url: "/api/invites" });
    expect(res.statusCode).toBe(401);
  });

  test("이메일이 확인되지 않은 Google 계정은 받지 않는다", async () => {
    const family = await prisma.family.create({ data: { name: "김씨네" } });
    const { code } = await createInvite({ familyId: family.id, userId: null });
    const outcome = await completeLogin({ ...mom, emailVerified: false }, code);
    expect(outcome).toEqual({ ok: false, error: "failed" });
  });
});
