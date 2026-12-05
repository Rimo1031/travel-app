import {
  apiErrorSchema,
  familySchema,
  familyUpdateSchema,
  inviteCodeSchema,
  inviteCreatedSchema,
} from "@travel/shared";
import type { FastifyPluginAsyncZod, ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  authenticate,
  type CookieOptions,
  clearSession,
  completeLogin,
  createInvite,
  type GoogleOidc,
  getFamily,
  pkceChallenge,
  type ResolveUserId,
  randomToken,
  scopeOf,
  setSession,
  updateFamily,
} from "../auth/index.ts";

// Google 로그인 흐름과 초대. 실패하면 화면이 아는 오류 코드로 /login?error= 에 돌려보낸다
// (apps/web/src/auth/login.ts: not_invited | invite_invalid | cancelled | failed).

const OAUTH_COOKIE = "tripin_oauth";
const OAUTH_MAX_AGE_S = 10 * 60;

const oauthStateSchema = z.object({
  state: z.string(),
  nonce: z.string(),
  verifier: z.string(),
  invite: z.string().nullable(),
});

export type AuthRouteDeps = {
  google: GoogleOidc | null;
  resolveUserId: ResolveUserId;
  cookies: CookieOptions;
  publicBaseUrl: string;
};

export function authRoutes(deps: AuthRouteDeps): FastifyPluginAsyncZod {
  return async (app) => {
    const loginError = (code: string) => `/login?error=${code}`;
    const oauthCookie = {
      signed: true,
      httpOnly: true,
      sameSite: "lax" as const,
      secure: deps.cookies.secure,
      path: "/api/auth",
    };

    /** Google 로그인 시작. 초대 링크에서 왔으면 invite 코드를 함께 실어 보낸다. */
    app.get(
      "/auth/login",
      { schema: { querystring: z.object({ invite: z.string().optional() }) } },
      async (req, reply) => {
        if (!deps.google) return reply.redirect(loginError("failed"));
        const invite = req.query.invite ?? null;
        if (invite !== null && !inviteCodeSchema.safeParse(invite).success) {
          return reply.redirect(loginError("invite_invalid"));
        }
        const flow = {
          state: randomToken(),
          nonce: randomToken(),
          verifier: randomToken(),
          invite,
        };
        reply.setCookie(OAUTH_COOKIE, JSON.stringify(flow), {
          ...oauthCookie,
          maxAge: OAUTH_MAX_AGE_S,
        });
        return reply.redirect(
          deps.google.authorizationUrl({
            state: flow.state,
            nonce: flow.nonce,
            codeChallenge: pkceChallenge(flow.verifier),
          }),
        );
      },
    );

    /** Google이 돌려보내는 곳. state·PKCE·ID 토큰을 검증하고 세션을 만든다. */
    app.get(
      "/auth/callback",
      {
        schema: {
          querystring: z.object({
            code: z.string().optional(),
            state: z.string().optional(),
            error: z.string().optional(),
          }),
        },
      },
      async (req, reply) => {
        const flow = readFlow(req.cookies[OAUTH_COOKIE], (v) => req.unsignCookie(v));
        reply.clearCookie(OAUTH_COOKIE, oauthCookie);

        if (req.query.error) {
          return reply.redirect(
            loginError(req.query.error === "access_denied" ? "cancelled" : "failed"),
          );
        }
        if (!deps.google || !flow || !req.query.code || req.query.state !== flow.state) {
          return reply.redirect(loginError("failed"));
        }

        let outcome: Awaited<ReturnType<typeof completeLogin>>;
        try {
          const identity = await deps.google.exchange({
            code: req.query.code,
            codeVerifier: flow.verifier,
            nonce: flow.nonce,
          });
          outcome = await completeLogin(identity, flow.invite);
        } catch (err) {
          req.log.warn({ err }, "google login failed");
          return reply.redirect(loginError("failed"));
        }
        if (!outcome.ok) return reply.redirect(loginError(outcome.error));

        setSession(reply, outcome.userId, deps.cookies);
        return reply.redirect("/");
      },
    );

    app.post("/auth/logout", { schema: { response: { 204: z.null() } } }, async (_req, reply) => {
      clearSession(reply, deps.cookies);
      return reply.code(204).send(null);
    });

    /** 가족 정보와 초대 (로그인 필요). 가족 구성원 누구나 할 수 있다. */
    app.register(async (plain) => {
      const authed = plain.withTypeProvider<ZodTypeProvider>();
      authed.addHook("preHandler", authenticate(deps.resolveUserId));
      const notFound = { error: "not_found", message: "가족을 찾을 수 없어요" };

      authed.get(
        "/family",
        { schema: { response: { 200: familySchema, 401: apiErrorSchema, 404: apiErrorSchema } } },
        async (req, reply) => (await getFamily(scopeOf(req))) ?? reply.code(404).send(notFound),
      );

      authed.patch(
        "/family",
        {
          schema: {
            body: familyUpdateSchema,
            response: { 200: familySchema, 401: apiErrorSchema, 404: apiErrorSchema },
          },
        },
        async (req, reply) =>
          (await updateFamily(scopeOf(req), req.body)) ?? reply.code(404).send(notFound),
      );

      authed.post(
        "/invites",
        { schema: { response: { 201: inviteCreatedSchema, 401: apiErrorSchema } } },
        async (req, reply) => {
          const { code, expiresAt } = await createInvite(scopeOf(req));
          return reply.code(201).send({
            url: `${deps.publicBaseUrl}/invite/${code}`,
            expiresAt: expiresAt.toISOString(),
          });
        },
      );
    });
  };
}

function readFlow(
  raw: string | undefined,
  unsign: (v: string) => { valid: boolean; value: string | null },
): z.infer<typeof oauthStateSchema> | null {
  if (!raw) return null;
  const u = unsign(raw);
  if (!u.valid || !u.value) return null;
  try {
    return oauthStateSchema.parse(JSON.parse(u.value));
  } catch {
    return null;
  }
}
