import { CircleAlert, CircleCheck, Info, Sparkles, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "./cn.ts";

export type Tone = "neutral" | "strong" | "primary" | "success" | "warning" | "danger" | "ai";

const badgeTones: Record<Tone, string> = {
  neutral: "bg-subtle text-ink-2",
  strong: "bg-primary text-white",
  primary: "bg-primary-soft text-primary-ink",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger-ink",
  ai: "bg-ai-soft text-ai",
};

export function Badge({
  tone = "neutral",
  children,
  className,
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1 rounded-sm px-2 text-caption font-semibold whitespace-nowrap",
        badgeTones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

const noticeTones = {
  info: { box: "bg-primary-soft text-primary-ink", Icon: Info },
  success: { box: "bg-success-soft text-success", Icon: CircleCheck },
  warning: { box: "bg-warning-soft text-warning", Icon: TriangleAlert },
  danger: { box: "bg-danger-soft text-danger-ink", Icon: CircleAlert },
  ai: { box: "bg-ai-soft text-ai", Icon: Sparkles },
} as const;

/** 화면 안에 놓이는 안내/오류 문구. 동작이 필요하면 action에 버튼을 넣는다. */
export function Notice({
  tone = "info",
  title,
  children,
  action,
}: {
  tone?: keyof typeof noticeTones;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  const { box, Icon } = noticeTones[tone];
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn("flex gap-3 rounded-md px-4 py-3", box)}
    >
      <Icon size={20} aria-hidden className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-label font-semibold">{title}</p>
        {children && <div className="mt-0.5 text-label">{children}</div>}
      </div>
      {action && <div className="shrink-0 self-center">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-skeleton rounded-sm bg-muted", className)} />;
}

/** 비어 있는 목록. 무엇을 하면 채워지는지 알려 준다. */
export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <div className="mb-4 flex size-12 items-center justify-center rounded-lg bg-subtle text-ink-3">
        {icon}
      </div>
      <p className="text-subtitle font-semibold text-ink">{title}</p>
      <p className="mt-1 max-w-[32ch] text-label text-ink-3">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
