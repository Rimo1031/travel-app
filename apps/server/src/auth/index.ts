// auth 모듈: 세션을 검증하고 인증된 사용자의 가족 범위(FamilyScope)를 제공한다.
// Cognito 연동은 아직 없고, 개발 전용 임시 로그인(DEV_AUTH_USER_EMAIL)만 있다.
export { getMe } from "./me.ts";
export { type FamilyScope, loadScope } from "./scope.ts";
export {
  authenticate,
  type ResolveUserId,
  resolveUserIdFromEnv,
  scopeOf,
} from "./session.ts";
