import { createRemoteJWKSet, jwtVerify } from "jose";

/*
 * Google OpenID Connect (Authorization Code + PKCE). Cognito 없이 Google에 직접 붙는다.
 * https://developers.google.com/identity/openid-connect/openid-connect
 */

const AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const JWKS_URL = new URL("https://www.googleapis.com/oauth2/v3/certs");
const ISSUERS = ["https://accounts.google.com", "accounts.google.com"];

export type GoogleIdentity = {
  /** Google 계정 고유 ID */
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
  /** 프로필 사진 주소 */
  picture: string | null;
};

export type GoogleOidc = {
  authorizationUrl(p: { state: string; nonce: string; codeChallenge: string }): string;
  /** 인가 코드를 토큰으로 바꾸고 ID 토큰을 검증해 신원을 돌려준다. 검증 실패면 throw. */
  exchange(p: { code: string; codeVerifier: string; nonce: string }): Promise<GoogleIdentity>;
};

export function createGoogleOidc(options: {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  fetch?: typeof fetch;
}): GoogleOidc {
  const doFetch = options.fetch ?? fetch;
  const jwks = createRemoteJWKSet(JWKS_URL);

  return {
    authorizationUrl({ state, nonce, codeChallenge }) {
      const url = new URL(AUTH_ENDPOINT);
      url.search = new URLSearchParams({
        client_id: options.clientId,
        redirect_uri: options.redirectUri,
        response_type: "code",
        scope: "openid email profile",
        state,
        nonce,
        code_challenge: codeChallenge,
        code_challenge_method: "S256",
        prompt: "select_account",
      }).toString();
      return url.toString();
    },

    async exchange({ code, codeVerifier, nonce }) {
      const res = await doFetch(TOKEN_ENDPOINT, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          code_verifier: codeVerifier,
          client_id: options.clientId,
          client_secret: options.clientSecret,
          redirect_uri: options.redirectUri,
          grant_type: "authorization_code",
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`Google token endpoint ${res.status}`);
      const body = (await res.json()) as { id_token?: unknown };
      if (typeof body.id_token !== "string") throw new Error("Google 응답에 id_token이 없다");

      const { payload } = await jwtVerify(body.id_token, jwks, {
        issuer: ISSUERS,
        audience: options.clientId,
      });
      if (payload.nonce !== nonce) throw new Error("ID 토큰 nonce 불일치");
      if (typeof payload.sub !== "string" || typeof payload.email !== "string") {
        throw new Error("ID 토큰에 sub/email이 없다");
      }
      return {
        sub: payload.sub,
        email: payload.email,
        emailVerified: payload.email_verified === true,
        name: typeof payload.name === "string" ? payload.name : null,
        picture:
          typeof payload.picture === "string" && payload.picture.startsWith("https://")
            ? payload.picture
            : null,
      };
    },
  };
}
