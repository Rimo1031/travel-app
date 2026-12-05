import { prisma } from "../db/index.ts";
import { randomToken, sha256Hex } from "./crypto.ts";
import type { FamilyScope } from "./scope.ts";

/** 초대 유효 기간 */
export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * 가족 초대를 만든다. 코드 원문은 여기서만 돌려주고 DB에는 해시만 남긴다.
 * scope가 없으면(첫 가족 만들기 스크립트) familyId로 직접 만든다.
 */
export async function createInvite(
  by: FamilyScope | { familyId: string; userId: null },
  now: Date = new Date(),
): Promise<{ code: string; expiresAt: Date }> {
  const code = randomToken(16);
  const expiresAt = new Date(now.getTime() + INVITE_TTL_MS);
  await prisma.invite.create({
    data: {
      familyId: by.familyId,
      codeHash: sha256Hex(code),
      createdById: by.userId,
      expiresAt,
    },
  });
  return { code, expiresAt };
}
