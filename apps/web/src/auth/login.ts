/**
 * 로그인 흐름의 클라이언트 쪽 계약. 서버(apps/server/src/routes/auth.ts)가 Google에 직접 붙는다.
 *
 * - 로그인 시작: 브라우저를 `/api/auth/login`으로 보낸다. 서버가 Google 로그인으로 넘기고,
 *   끝나면 세션 쿠키를 굽고 `/`로 돌려보낸다. 초대 링크로 왔다면 `invite` 코드를 함께 넘긴다.
 * - 실패: 서버는 `/login?error=<코드>`로 돌려보낸다. 코드는 아래 LoginError.
 * - 로그아웃: `POST /api/auth/logout`
 */
export const loginErrors = ["not_invited", "invite_invalid", "cancelled", "failed"] as const;
export type LoginError = (typeof loginErrors)[number];

export function parseLoginError(value: string | null): LoginError | null {
  return loginErrors.find((e) => e === value) ?? null;
}

export function loginUrl(invite?: string): string {
  const params = new URLSearchParams();
  if (invite) params.set("invite", invite);
  const qs = params.toString();
  return `/api/auth/login${qs ? `?${qs}` : ""}`;
}

export async function logout(): Promise<void> {
  await fetch("/api/auth/logout", { method: "POST" });
}
