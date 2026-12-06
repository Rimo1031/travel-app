import type { Family, FamilyUpdate } from "@travel/shared";
import { prisma } from "../db/index.ts";
import type { FamilyScope } from "./scope.ts";

/** 내 가족의 이름과 구성원(가입한 순). 구성원 모두 같은 권한이다. */
export async function getFamily(scope: FamilyScope): Promise<Family | null> {
  const family = await prisma.family.findUnique({
    where: { id: scope.familyId },
    include: { members: { orderBy: { createdAt: "asc" } } },
  });
  if (!family) return null;
  return {
    name: family.name,
    members: family.members.map((m) => ({
      userId: m.id,
      displayName: m.displayName,
      email: m.email,
      avatarUrl: m.avatarUrl,
      joinedAt: m.createdAt.toISOString(),
      isMe: m.id === scope.userId,
    })),
  };
}

/** 가족 이름 바꾸기. 구성원 누구나 할 수 있다. */
export async function updateFamily(
  scope: FamilyScope,
  input: FamilyUpdate,
): Promise<Family | null> {
  await prisma.family.update({ where: { id: scope.familyId }, data: { name: input.name } });
  return getFamily(scope);
}
