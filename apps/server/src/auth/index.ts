// auth 모듈: 세션을 검증하고 인증된 사용자의 가족 범위(FamilyScope)를 제공한다.
// Cognito 연동은 아직 없다.
export { type FamilyScope, loadScope } from "./scope.ts";
