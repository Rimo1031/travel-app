import type { ReactNode } from "react";

/**
 * 로그인·초대 화면의 틀. 앱 헤더/하단 탭 없이, 위에는 로고와 소개, 아래에는 행동.
 * 모바일은 행동을 엄지 닿는 아래쪽에 두고, 넓은 화면에서는 한 덩어리로 가운데 모은다.
 */
export function AuthShell({
  title,
  description,
  children,
}: {
  title: ReactNode;
  description: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col px-6 pt-[max(env(safe-area-inset-top),3rem)] pb-[max(env(safe-area-inset-bottom),2rem)] md:justify-center md:py-16">
      <div className="flex flex-1 flex-col justify-center md:flex-none">
        <img src="/brand/logo.svg" alt="Tripin" className="h-12 w-auto self-start" />
        <h1 className="mt-8 text-headline font-bold text-ink">{title}</h1>
        <p className="mt-2 text-body text-ink-2">{description}</p>
      </div>
      <div className="mt-10 flex flex-col gap-4">{children}</div>
    </main>
  );
}
