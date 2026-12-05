import { MapPin, Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "./cn.ts";
import { Badge } from "./feedback.tsx";

/** 일정 항목의 시간상 상태. 오늘 날짜 기준으로 화면에서 계산한다. */
export type ItemStatus = "done" | "now" | "next" | "upcoming";

const statusBadge: Record<
  ItemStatus,
  { label: string; tone: "neutral" | "primary" | "success" } | null
> = {
  done: { label: "완료", tone: "neutral" },
  now: { label: "진행 중", tone: "primary" },
  next: { label: "다음", tone: "success" },
  upcoming: null,
};

export type ItineraryItemView = {
  id: string;
  /** "HH:mm". 시간이 정해지지 않은 항목은 비운다. */
  time?: string;
  title: string;
  place?: string;
  memo?: string;
  status: ItemStatus;
  /** AI 비서가 방금 바꾼 항목이면 true */
  changedByAi?: boolean;
};

/**
 * 하루 일정의 한 줄. 시각 | 제목·장소·메모 | 상태 순서로 읽힌다.
 * 행 전체가 버튼이라 편집 화면이나 상세로 이어진다.
 */
export function ItineraryRow({
  item,
  onSelect,
  trailing,
}: {
  item: ItineraryItemView;
  onSelect?: () => void;
  trailing?: ReactNode;
}) {
  const badge = statusBadge[item.status];
  const done = item.status === "done";
  const now = item.status === "now";

  const body = (
    <>
      <span
        className={cn(
          "tabular w-12 shrink-0 pt-px text-body font-semibold",
          now ? "text-primary-ink" : done ? "text-ink-3" : "text-ink",
        )}
      >
        {item.time ?? "—"}
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn("block text-body font-semibold", done ? "text-ink-3" : "text-ink")}>
          {item.title}
        </span>
        {item.place && (
          <span className="mt-0.5 flex items-start gap-1 text-label text-ink-3">
            <MapPin size={14} aria-hidden className="mt-[3px] shrink-0" />
            <span className="line-clamp-2 text-pretty">{item.place}</span>
          </span>
        )}
        {item.memo && <span className="mt-1 block text-label text-ink-2">{item.memo}</span>}
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        {badge && <Badge tone={badge.tone}>{badge.label}</Badge>}
        {item.changedByAi && (
          <Badge tone="ai">
            <Sparkles size={12} aria-hidden />
            AI 수정
          </Badge>
        )}
        {trailing}
      </span>
    </>
  );

  const rowClass = cn(
    "flex w-full items-start gap-4 rounded-md px-4 py-3.5 text-left transition-colors duration-150",
    now && "bg-primary-soft",
    item.changedByAi && !now && "bg-ai-soft",
    onSelect && !now && !item.changedByAi && "hover:bg-subtle",
    onSelect && now && "hover:bg-primary-soft-hover",
  );

  return (
    <li aria-current={now ? "step" : undefined}>
      {onSelect ? (
        <button type="button" onClick={onSelect} className={rowClass}>
          {body}
        </button>
      ) : (
        <div className={rowClass}>{body}</div>
      )}
    </li>
  );
}

export function ItineraryList({ children, label }: { children: ReactNode; label: string }) {
  return (
    <ol aria-label={label} className="flex flex-col gap-1">
      {children}
    </ol>
  );
}
