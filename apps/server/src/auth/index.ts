// auth 모듈: Google 로그인(OpenID Connect), 세션 쿠키, 초대, 인증된 사용자의 가족 범위(FamilyScope).
// 로컬 개발에는 세션이 없을 때 쓰는 개발 전용 임시 로그인(DEV_AUTH_USER_EMAIL)이 있다.

export { pkceChallenge, randomToken } from "./crypto.ts";
export { getFamily, updateFamily } from "./family.ts";
export { createGoogleOidc, type GoogleIdentity, type GoogleOidc } from "./google.ts";
export { createInvite, INVITE_TTL_MS } from "./invites.ts";
export { completeLogin, type LoginOutcome } from "./login.ts";
export { getMe } from "./me.ts";
export { type FamilyScope, loadScope } from "./scope.ts";
export {
  authenticate,
  type CookieOptions,
  clearSession,
  createSessionResolver,
  type ResolveUserId,
  SESSION_COOKIE,
  scopeOf,
  setSession,
} from "./session.ts";
