import { CalendarDays } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "./button.tsx";
import { addDays, CalendarGrid, daysBetween, localToday, shortDay } from "./calendar.tsx";
import { cn } from "./cn.ts";
import { Dialog } from "./dialog.tsx";

/*
 * 기간 고르기. 칸을 누르면 달력(Dialog: 모바일 아래 시트, 데스크톱 가운데)이 뜨고,
 * 시작일 → 종료일을 차례로 누른다. 달력 칸·키보드는 calendar.tsx (날짜 하나 고르기와 같은 칸).
 */

export type DateRange = { start: string; end: string };

export function DateRangeField({
  label,
  value,
  onChange,
  maxDays,
  error,
}: {
  label: string;
  value: DateRange | null;
  onChange: (v: DateRange) => void;
  /** 고를 수 있는 최대 일수 (시작일 포함) */
  maxDays?: number;
  error?: string;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();

  return (
    <div className="flex flex-col gap-1.5">
      <span id={`${id}-label`} className="text-label font-medium text-ink-2">
        {label}
      </span>
      <button
        type="button"
        aria-labelledby={`${id}-label ${id}-value`}
        aria-haspopup="dialog"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-msg` : undefined}
        onClick={() => setOpen(true)}
        className="flex h-12 w-full items-center gap-2.5 rounded-md border border-line-control bg-bg px-3.5 text-left text-body transition-[border-color,box-shadow] duration-150 hover:border-ink-3 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary-soft-hover focus-visible:outline-none aria-invalid:border-danger"
      >
        <CalendarDays size={18} aria-hidden className="shrink-0 text-ink-3" />
        <span
          id={`${id}-value`}
          className={cn("tabular min-w-0 flex-1 truncate", !value && "text-ink-3")}
        >
          {value ? rangeText(value) : "날짜를 골라 주세요"}
        </span>
        {value && (
          <span className="tabular shrink-0 text-label font-semibold text-ink-2">
            {nightsText(value)}
          </span>
        )}
      </button>
      {error && (
        <p id={`${id}-msg`} className="text-caption text-danger-ink">
          {error}
        </p>
      )}
      <Dialog open={open} onClose={() => setOpen(false)} label={label}>
        {open && (
          <RangeCalendar
            initial={value}
            maxDays={maxDays}
            onDone={(v) => {
              onChange(v);
              setOpen(false);
            }}
          />
        )}
      </Dialog>
    </div>
  );
}

function RangeCalendar({
  initial,
  maxDays,
  onDone,
}: {
  initial: DateRange | null;
  maxDays?: number;
  onDone: (v: DateRange) => void;
}) {
  const [start, setStart] = useState<string | null>(initial?.start ?? null);
  const [end, setEnd] = useState<string | null>(initial?.end ?? null);
  const [hover, setHover] = useState<string | null>(null);

  const picking = start !== null && end === null;
  const limit = picking && maxDays ? addDays(start, maxDays - 1) : null;
  const rangeEnd = end ?? (picking && hover && hover >= start ? hover : null);

  function pick(d: string) {
    if (limit !== null && d > limit) return;
    if (!start || end || d < start) {
      setStart(d);
      setEnd(null);
    } else {
      setEnd(d);
    }
  }

  return (
    <div className="pt-1">
      <p className="pr-8 text-subtitle font-semibold text-ink">여행 기간</p>
      <p className="mt-0.5 text-label text-ink-3">
        {picking
          ? "끝나는 날을 눌러 주세요"
          : start && end
            ? "바꾸려면 시작하는 날을 다시 눌러 주세요"
            : "시작하는 날을 눌러 주세요"}
      </p>

      <CalendarGrid
        initialFocus={initial?.start ?? localToday()}
        onPick={pick}
        onHover={setHover}
        cell={(d) => {
          const isStart = d === start;
          const isEnd = d === rangeEnd;
          const inRange = start !== null && rangeEnd !== null && d > start && d < rangeEnd;
          return {
            selected: isStart || isEnd,
            disabled: limit !== null && d > limit,
            tags: [isStart && "시작일", d === end && "종료일", inRange && "기간에 포함"],
            // 시작~끝 사이를 잇는 연보라 띠
            tdClass: cn(
              (inRange ||
                (isStart && rangeEnd && rangeEnd !== start) ||
                (isEnd && start !== rangeEnd)) &&
                "before:absolute before:inset-y-1 before:bg-primary-soft",
              inRange && "before:inset-x-0",
              isStart && rangeEnd && rangeEnd !== start && "before:right-0 before:left-1/2",
              isEnd && start !== rangeEnd && "before:right-1/2 before:left-0",
            ),
          };
        }}
      />

      <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-4">
        <p className="tabular min-w-0 text-label text-ink-2">
          {start ? (
            <>
              <span className="font-semibold text-ink">
                {rangeText({ start, end: end ?? start })}
              </span>
              <span className="text-ink-3"> · {nightsText({ start, end: end ?? start })}</span>
            </>
          ) : (
            <span className="text-ink-3">아직 고르지 않았어요</span>
          )}
        </p>
        <Button disabled={!start} onClick={() => start && onDone({ start, end: end ?? start })}>
          확인
        </Button>
      </div>
    </div>
  );
}

/* ── 문구 ────────────────────────────────────────────────────────── */

/** "5월 1일 (토) – 5월 3일 (월)" (같은 날이면 하나만) */
export function rangeText(r: DateRange) {
  return r.start === r.end ? shortDay(r.start) : `${shortDay(r.start)} – ${shortDay(r.end)}`;
}
/** "2박 3일" / "당일" */
export function nightsText(r: DateRange) {
  const days = daysBetween(r.start, r.end) + 1;
  return days === 1 ? "당일" : `${days - 1}박 ${days}일`;
}
