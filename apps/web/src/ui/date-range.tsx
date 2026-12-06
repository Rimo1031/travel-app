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

/** 달력 안내 문구 (기본은 여행 기간) */
export type RangeWords = { title: string; start: string; end: string };
const tripWords: RangeWords = { title: "여행 기간", start: "시작하는 날", end: "끝나는 날" };

export function DateRangeField({
  label,
  value,
  onChange,
  maxDays,
  error,
  min,
  max,
  minNights = 0,
  words = tripWords,
  countText = nightsText,
  onClear,
  hint,
}: {
  label: string;
  value: DateRange | null;
  onChange: (v: DateRange) => void;
  /** 고를 수 있는 최대 일수 (시작일 포함) */
  maxDays?: number;
  error?: string;
  /** 고를 수 있는 가장 이른·늦은 날 */
  min?: string;
  max?: string;
  /** 시작~끝 사이 최소 박 수 (1이면 같은 날은 못 고른다) */
  minNights?: number;
  words?: RangeWords;
  /** 칸 오른쪽의 기간 문구 (기본 "2박 3일") */
  countText?: (r: DateRange) => string;
  /** 주면 선택 항목: 라벨에 "(선택)", 달력에 '지우기' */
  onClear?: () => void;
  hint?: string;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();

  return (
    <div className="flex flex-col gap-1.5">
      <span id={`${id}-label`} className="text-label font-medium text-ink-2">
        {label}
        {onClear && <span className="font-normal text-ink-3"> (선택)</span>}
      </span>
      <button
        type="button"
        aria-labelledby={`${id}-label ${id}-value`}
        aria-haspopup="dialog"
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? `${id}-msg` : undefined}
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
            {countText(value)}
          </span>
        )}
      </button>
      {error ? (
        <p id={`${id}-msg`} className="text-caption text-danger-ink">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-msg`} className="text-caption text-ink-3">
            {hint}
          </p>
        )
      )}
      <Dialog open={open} onClose={() => setOpen(false)} label={label}>
        {open && (
          <RangeCalendar
            initial={value}
            maxDays={maxDays}
            min={min}
            max={max}
            minNights={minNights}
            words={words}
            countText={countText}
            onDone={(v) => {
              onChange(v);
              setOpen(false);
            }}
            onClear={
              onClear &&
              (() => {
                onClear();
                setOpen(false);
              })
            }
          />
        )}
      </Dialog>
    </div>
  );
}

function RangeCalendar({
  initial,
  maxDays,
  min,
  max,
  minNights,
  words,
  countText,
  onDone,
  onClear,
}: {
  initial: DateRange | null;
  maxDays?: number;
  min?: string;
  max?: string;
  minNights: number;
  words: RangeWords;
  countText: (r: DateRange) => string;
  onDone: (v: DateRange) => void;
  onClear?: () => void;
}) {
  const [start, setStart] = useState<string | null>(initial?.start ?? null);
  const [end, setEnd] = useState<string | null>(initial?.end ?? null);
  const [hover, setHover] = useState<string | null>(null);

  const picking = start !== null && end === null;
  const limit = picking && maxDays ? addDays(start, maxDays - 1) : null;
  // 끝 날로 고를 수 있는 가장 이른 날 (minNights박 이상)
  const earliestEnd = picking ? addDays(start, minNights) : null;
  const rangeEnd =
    end ?? (picking && hover && earliestEnd !== null && hover >= earliestEnd ? hover : null);
  const outside = (d: string) => (min !== undefined && d < min) || (max !== undefined && d > max);
  const disabled = (d: string) =>
    outside(d) ||
    (limit !== null && d > limit) ||
    // 끝 날을 고르는 중엔 시작보다 앞(새 시작으로 바뀐다)은 되고, 시작~최소 박 수 사이는 안 된다
    (picking && earliestEnd !== null && start !== null && d >= start && d < earliestEnd);

  function pick(d: string) {
    if (disabled(d)) return;
    if (!start || end || d < start) {
      setStart(d);
      setEnd(null);
    } else {
      setEnd(d);
    }
  }
  // 확인: 끝을 안 골랐으면 시작일 하루 (최소 박 수가 있으면 끝을 골라야 한다)
  const result: DateRange | null = start
    ? end
      ? { start, end }
      : minNights === 0
        ? { start, end: start }
        : null
    : null;

  return (
    <div className="pt-1">
      <p className="pr-8 text-subtitle font-semibold text-ink">{words.title}</p>
      <p className="mt-0.5 text-label text-ink-3">
        {picking
          ? `${words.end}을 눌러 주세요`
          : start && end
            ? `바꾸려면 ${words.start}을 다시 눌러 주세요`
            : `${words.start}을 눌러 주세요`}
      </p>

      <CalendarGrid
        initialFocus={initial?.start ?? (min && localToday() < min ? min : localToday())}
        onPick={pick}
        onHover={setHover}
        cell={(d) => {
          const isStart = d === start;
          const isEnd = d === rangeEnd;
          const inRange = start !== null && rangeEnd !== null && d > start && d < rangeEnd;
          return {
            selected: isStart || isEnd,
            disabled: disabled(d),
            tags: [isStart && words.start, d === end && words.end, inRange && "기간에 포함"],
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
              {result && <span className="text-ink-3"> · {countText(result)}</span>}
            </>
          ) : (
            <span className="text-ink-3">아직 고르지 않았어요</span>
          )}
        </p>
        <div className="flex shrink-0 gap-2">
          {onClear && (
            <Button variant="ghost" onClick={onClear}>
              지우기
            </Button>
          )}
          <Button disabled={!result} onClick={() => result && onDone(result)}>
            확인
          </Button>
        </div>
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
