import { useQuery } from "@tanstack/react-query";
import { daySummarySchema, type TripItem } from "@travel/shared";
import { Sparkles } from "lucide-react";
import { apiGet } from "../api.ts";
import { cn } from "./cn.ts";
import { Skeleton } from "./feedback.tsx";

/** 요약을 받을 만한 날인지: 서버(day-summaries)는 관광 일정으로만 요약을 만든다 */
export function hasSummaryItems(items: Pick<TripItem, "category">[]): boolean {
  return items.some((i) => i.category === "sight");
}

/**
 * 하루 일정의 AI 요약 (GET /api/trips/:id/days/:date/summary). 처음엔 만드는 데 몇 초 걸릴 수 있다.
 * 요약이 없거나 실패하면 아무것도 그리지 않는다. 일정이 바뀌면 부르는 쪽이 ["day-summary", tripId]를 무효화한다.
 */
export function DaySummaryCard({
  tripId,
  date,
  loadingText = "AI가 오늘 일정을 요약하는 중이에요",
  className = "mt-3",
}: {
  tripId: string;
  date: string;
  loadingText?: string;
  className?: string;
}) {
  const q = useQuery({
    queryKey: ["day-summary", tripId, date],
    queryFn: () => apiGet(`/api/trips/${tripId}/days/${date}/summary`, daySummarySchema),
    // 서버가 일정이 바뀌었는지 보고 다시 만든다: 다시 열 때 확인해도 바뀌지 않았으면 바로 온다
    staleTime: 60_000,
    retry: false,
  });
  if (q.isPending) {
    return (
      <div role="status" className={cn("rounded-md bg-ai-soft px-4 py-3", className)}>
        <p className="flex items-center gap-1.5 text-caption font-semibold text-ai">
          <Sparkles size={14} aria-hidden />
          {loadingText}
        </p>
        <Skeleton className="mt-2 h-4 w-full" />
        <Skeleton className="mt-1.5 h-4 w-2/3" />
      </div>
    );
  }
  const summary = q.data?.summary;
  if (!summary) return null;
  return (
    <div className={cn("rounded-md bg-ai-soft px-4 py-3", className)}>
      <p className="flex items-center gap-1.5 text-caption font-semibold text-ai">
        <Sparkles size={14} aria-hidden />
        AI 요약
      </p>
      <p className="mt-1 text-body text-pretty text-ink">{summary}</p>
    </div>
  );
}
