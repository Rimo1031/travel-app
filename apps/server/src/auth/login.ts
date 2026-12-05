import { prisma } from "../db/index.ts";
import { sha256Hex } from "./crypto.ts";
import type { GoogleIdentity } from "./google.ts";

export type LoginOutcome =
  | { ok: true; userId: string; joined: boolean }
  | { ok: false; error: "not_invited" | "invite_invalid" | "failed" };

/**
 * Google 신원으로 로그인을 끝낸다.
 * 1) 이미 가입한 계정(google_sub)이면 그 사용자
 * 2) 아니면 초대 코드가 유효할 때만(7일 안, 아직 안 씀) 그 가족에 새 사용자로 합류. 초대는 같은 트랜잭션에서 사용 처리
 * 3) 초대가 없으면 not_invited, 있는데 쓸 수 없으면 invite_invalid
 */
export async function completeLogin(
  identity: GoogleIdentity,
  inviteCode: string | null,
  now: Date = new Date(),
): Promise<LoginOutcome> {
  if (!identity.emailVerified) return { ok: false, error: "failed" };

  const existing = await prisma.appUser.findUnique({
    where: { googleSub: identity.sub },
    select: { id: true, avatarUrl: true },
  });
  if (existing) {
    // 프로필 사진은 Google 쪽에서 바뀔 수 있어 로그인할 때마다 맞춘다
    if (existing.avatarUrl !== identity.picture) {
      await prisma.appUser.update({
        where: { id: existing.id },
        data: { avatarUrl: identity.picture },
      });
    }
    return { ok: true, userId: existing.id, joined: false };
  }
  if (!inviteCode) return { ok: false, error: "not_invited" };

  return prisma
    .$transaction(async (tx) => {
      const invite = await tx.invite.findUnique({ where: { codeHash: sha256Hex(inviteCode) } });
      if (!invite || invite.usedAt || invite.expiresAt <= now) {
        return { ok: false as const, error: "invite_invalid" as const };
      }
      // 이메일은 한 가족에만 속한다 (google_sub가 다른 같은 이메일 계정은 받지 않는다)
      const emailTaken = await tx.appUser.findUnique({ where: { email: identity.email } });
      if (emailTaken) return { ok: false as const, error: "failed" as const };

      const user = await tx.appUser.create({
        data: {
          familyId: invite.familyId,
          googleSub: identity.sub,
          email: identity.email,
          displayName: identity.name ?? identity.email.split("@")[0] ?? identity.email,
          avatarUrl: identity.picture,
        },
      });
      // 동시에 같은 초대를 쓰는 경우 한쪽만 성공한다
      const used = await tx.invite.updateMany({
        where: { id: invite.id, usedAt: null },
        data: { usedAt: now, usedById: user.id },
      });
      if (used.count !== 1) throw new InviteRaceError();
      return { ok: true as const, userId: user.id, joined: true };
    })
    .catch((err) => {
      if (err instanceof InviteRaceError)
        return { ok: false as const, error: "invite_invalid" as const };
      throw err;
    });
}

class InviteRaceError extends Error {}
