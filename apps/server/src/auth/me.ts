import type { Me } from "@travel/shared";
import { prisma } from "../db/index.ts";
import type { FamilyScope } from "./scope.ts";

export async function getMe(scope: FamilyScope): Promise<Me | null> {
  const user = await prisma.appUser.findFirst({
    where: { id: scope.userId, familyId: scope.familyId },
    include: { family: { select: { name: true } } },
  });
  if (!user) return null;
  return {
    userId: user.id,
    displayName: user.displayName,
    email: user.email,
    avatarUrl: user.avatarUrl,
    familyName: user.family.name,
  };
}
