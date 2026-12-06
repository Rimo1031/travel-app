import type { TripItem } from "@travel/shared";
import { ArrowDownToLine, ArrowUpToLine } from "lucide-react";
import { useState } from "react";
import { cn } from "../ui/cn.ts";
import { Notice } from "../ui/feedback.tsx";
import { Sheet } from "../ui/sheet.tsx";
import { formatShortDate } from "../ui/trip-item.tsx";

export type MoveWhere = "first" | "last";

/**
 * '다른 날로 옮기기' 시트 (일정 옮기기 모드의 달력 버튼). 날짜마다 일정 수와 첫 일정을 보여 주고,
 * 고르면 바로 옮긴다. 그날 맨 앞·맨 뒤 중 어디에 넣을지 고를 수 있다 (기본 맨 뒤).
 * 다른 날로 옮기면 서버가 방문함 체크를 풀고 연결된 경비의 날짜도 함께 옮긴다.
 */
export function MoveDaySheet({
  item,
  dates,
  items,
  pending,
  error,
  onPick,
  onClose,
}: {
  /** 옮길 일정. null이면 닫힘 */
  item: TripItem | null;
  dates: string[];
  /** 여행의 모든 일정 (서버 정렬 순서) */
  items: TripItem[];
  pending: boolean;
  error: string | null;
  onPick: (date: string, where: MoveWhere) => void;
  onClose: () => void;
}) {
  const [where, setWhere] = useState<MoveWhere>("last");

  return (
    <Sheet
      open={item !== null}
      onClose={() => {
        setWhere("last");
        onClose();
      }}
      title="다른 날로 옮기기"
    >
      {item && (
        <div className="flex flex-col gap-5">
          <p className="text-body text-ink-2">
            <span className="font-semibold text-ink">{item.title}</span>을(를) 옮길 날을 골라요.
          </p>

          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-label font-medium text-ink-2">그날의</legend>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ["first", "맨 앞에", ArrowUpToLine],
                  ["last", "맨 뒤에", ArrowDownToLine],
                ] as const
              ).map(([value, label, Icon]) => (
                <label
                  key={value}
                  className={cn(
                    "flex cursor-pointer items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-label font-medium transition-colors duration-150 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary",
                    where === value
                      ? "border-primary bg-primary-soft text-primary-ink"
                      : "border-line text-ink-2 hover:bg-subtle",
                  )}
                >
                  <input
                    type="radio"
                    name="move-where"
                    value={value}
                    checked={where === value}
                    onChange={() => setWhere(value)}
                    className="sr-only"
                  />
                  <Icon size={16} aria-hidden />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>

          {error && (
            <Notice tone="danger" title="일정을 옮기지 못했어요">
              {error}
            </Notice>
          )}

          <ul className="flex flex-col gap-2">
            {dates.map((d, i) => {
              const current = d === item.date;
              const day = items.filter((x) => x.date === d && x.id !== item.id);
              const first = day[0];
              return (
                <li key={d}>
                  <button
                    type="button"
                    disabled={current || pending}
                    aria-current={current ? "date" : undefined}
                    onClick={() => onPick(d, where)}
                    className={cn(
                      "flex min-h-12 w-full items-center gap-3 rounded-md border border-line px-4 py-3 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                      current ? "opacity-50" : "hover:bg-subtle disabled:opacity-60",
                    )}
                  >
                    <span className="tabular w-12 shrink-0 text-label font-semibold text-ink">
                      {i + 1}일차
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="tabular block text-body text-ink">
                        {formatShortDate(d)}
                        {current && <span className="ml-1.5 text-caption text-ink-3">지금 날</span>}
                      </span>
                      <span className="block truncate text-caption text-ink-3">
                        {day.length === 0
                          ? "일정 없음"
                          : `일정 ${day.length}개 · ${first?.title}${day.length > 1 ? " 외" : ""}`}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Sheet>
  );
}
