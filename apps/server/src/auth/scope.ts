import { prisma } from "../db/index.ts";

declare const scopeBrand: unique symbol;

/**
 * 인증된 사용자의 가족 범위. trips 함수는 familyId 문자열 대신 이것을 받는다.
 *
 * 이 값은 auth 모듈만 만든다: 서버가 검증한 세션의 사용자 ID로 DB에서 사용자를 찾아
 * 그 사용자의 family_id를 담는다. 요청 본문·쿼리·경로, 모델(LLM) 도구 인자에서 온 값으로
 * 만들지 않는다. 다른 곳에서 객체 리터럴로 흉내 내면 brand가 없어 타입 에러가 난다.
 */
export type FamilyScope = Readonly<{ familyId: string; userId: string }> & {
  readonly [scopeBrand]: true;
};

/**
 * 세션에서 검증된 사용자 ID로 범위를 만든다. 사용자가 없으면 null.
 * userId는 반드시 서버가 검증한 세션에서 꺼낸 값이어야 한다.
 */
export async function loadScope(verifiedUserId: string): Promise<FamilyScope | null> {
  const user = await prisma.appUser.findUnique({
    where: { id: verifiedUserId },
    select: { id: true, familyId: true },
  });
  if (!user) return null;
  return Object.freeze({ familyId: user.familyId, userId: user.id }) as FamilyScope;
}
