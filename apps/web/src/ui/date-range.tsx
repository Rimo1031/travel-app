import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { Button, IconButton } from "./button.tsx";
import { cn } from "./cn.ts";
import { Dialog } from "./dialog.tsx";

/*
 * 기간 고르기. 칸을 누르면 달력(Dialog: 모바일 아래 시트, 데스크톱 가운데)이 뜨고,
 * 시작일 → 종료일을 차례로 누른다. 날짜는 "YYYY-MM-DD" 문자열(시간대 없는 날짜)로만 다룬다.
 * 키보드: 화살표 ±1일/±1주, Home/End 주의 처음/끝, PageUp/PageDown ±1달, Enter·Space 고르기.
 */

export type DateRange = { start: string; end: string };

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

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
  const today = localToday();
  const [start, setStart] = useState<string | null>(initial?.start ?? null);
  const [end, setEnd] = useState<string | null>(initial?.end ?? null);
  const [hover, setHover] = useState<string | null>(null);
  const [focus, setFocus] = useState(initial?.start ?? today);
  const [month, setMonth] = useState(monthOf(focus));
  const gridRef = useRef<HTMLTableElement>(null);
  const keyboard = useRef(false);
  const titleId = useId();

  // 키보드로 옮긴 경우에만 포커스를 따라간다 (달을 넘기면 새 달의 그 날짜로)
  useEffect(() => {
    if (!keyboard.current) return;
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-date="${focus}"]`)?.focus();
  }, [focus]);

  const picking = start !== null && end === null;
  const limit = picking && maxDays ? addDays(start, maxDays - 1) : null;
  const rangeEnd = end ?? (picking && hover && hover >= start ? hover : null);

  function disabled(d: string) {
    return limit !== null && d > limit;
  }

  function pick(d: string) {
    if (disabled(d)) return;
    if (!start || end || d < start) {
      setStart(d);
      setEnd(null);
    } else {
      setEnd(d);
    }
  }

  function move(d: string) {
    keyboard.current = true;
    setFocus(d);
    if (monthOf(d) !== month) setMonth(monthOf(d));
  }

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>, d: string) {
    const dow = weekday(d);
    const map: Record<string, () => string> = {
      ArrowLeft: () => addDays(d, -1),
      ArrowRight: () => addDays(d, 1),
      ArrowUp: () => addDays(d, -7),
      ArrowDown: () => addDays(d, 7),
      Home: () => addDays(d, -dow),
      End: () => addDays(d, 6 - dow),
      PageUp: () => addMonths(d, -1),
      PageDown: () => addMonths(d, 1),
    };
    const next = map[e.key];
    if (next) {
      e.preventDefault();
      move(next());
    }
  }

  const cells = monthCells(month);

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

      <div className="mt-4 flex items-center justify-between">
        <IconButton
          label="이전 달"
          icon={ChevronLeft}
          size="sm"
          onClick={() => {
            keyboard.current = false;
            setMonth(addMonths(month, -1));
          }}
        />
        <p id={titleId} aria-live="polite" className="tabular text-body font-semibold text-ink">
          {monthTitle(month)}
        </p>
        <IconButton
          label="다음 달"
          icon={ChevronRight}
          size="sm"
          onClick={() => {
            keyboard.current = false;
            setMonth(addMonths(month, 1));
          }}
        />
      </div>

      <table
        ref={gridRef}
        aria-labelledby={titleId}
        className="mt-2 w-full table-fixed border-collapse"
        onMouseLeave={() => setHover(null)}
      >
        <thead>
          <tr>
            {WEEKDAYS.map((w, i) => (
              <th
                key={w}
                scope="col"
                abbr={`${w}요일`}
                className={cn(
                  "py-1.5 text-center text-caption font-semibold",
                  i === 0 ? "text-danger-ink" : "text-ink-3",
                )}
              >
                {w}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {chunk(cells, 7).map((week, w) => (
            <tr key={week.find(Boolean) ?? `${month}-${w}`}>
              {week.map((d, i) => {
                if (!d) {
                  // 그달이 아닌 빈칸: 주 안의 자리(i)가 곧 정체성
                  // biome-ignore lint/suspicious/noArrayIndexKey: 빈칸은 주 안의 위치로만 구분된다
                  return <td key={`blank-${i}`} aria-hidden className="h-11" />;
                }
                const isStart = d === start;
                const isEnd = d === rangeEnd;
                const inRange = start !== null && rangeEnd !== null && d > start && d < rangeEnd;
                const off = disabled(d);
                const edge = isStart || isEnd;
                return (
                  <td
                    key={d}
                    className={cn(
                      "relative h-11 p-0 text-center",
                      // 시작~끝 사이를 잇는 연보라 띠
                      (inRange ||
                        (isStart && rangeEnd && rangeEnd !== start) ||
                        (isEnd && start !== rangeEnd)) &&
                        "before:absolute before:inset-y-1 before:bg-primary-soft",
                      inRange && "before:inset-x-0",
                      isStart && rangeEnd && rangeEnd !== start && "before:right-0 before:left-1/2",
                      isEnd && start !== rangeEnd && "before:right-1/2 before:left-0",
                    )}
                  >
                    <button
                      type="button"
                      data-date={d}
                      tabIndex={d === (monthOf(focus) === month ? focus : month) ? 0 : -1}
                      disabled={off}
                      aria-label={dayLabel(d, {
                        isStart,
                        isEnd: d === end,
                        inRange,
                        today: d === today,
                      })}
                      onClick={() => {
                        keyboard.current = false;
                        setFocus(d);
                        pick(d);
                      }}
                      onKeyDown={(e) => onKeyDown(e, d)}
                      onMouseEnter={() => setHover(d)}
                      onFocus={() => setHover(d)}
                      className={cn(
                        "tabular relative z-10 mx-auto flex size-10 items-center justify-center rounded-full text-label transition-colors duration-150",
                        edge
                          ? "bg-primary font-bold text-white"
                          : off
                            ? "text-ink-disabled"
                            : cn("text-ink hover:bg-subtle", weekday(d) === 0 && "text-danger-ink"),
                        d === today &&
                          !edge &&
                          "font-bold underline decoration-2 underline-offset-4",
                      )}
                    >
                      {Number(d.slice(8))}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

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

/* ── 날짜 계산 ("YYYY-MM-DD", UTC 기준 순수 날짜) ─────────────────── */

function toDate(d: string) {
  return new Date(`${d}T00:00:00Z`);
}
function iso(date: Date) {
  return date.toISOString().slice(0, 10);
}
export function addDays(d: string, n: number) {
  return iso(new Date(toDate(d).getTime() + n * 86_400_000));
}
function addMonths(d: string, n: number) {
  const x = toDate(d);
  const day = x.getUTCDate();
  const target = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + n, 1));
  const last = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(day, last));
  return iso(target);
}
function monthOf(d: string) {
  return `${d.slice(0, 7)}-01`;
}
function weekday(d: string) {
  return toDate(d).getUTCDay();
}
function localToday() {
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}
/** 달력 칸: 앞쪽 빈칸(null) + 그달 날짜, 7의 배수로 맞춤 */
function monthCells(first: string): Array<string | null> {
  const lead = weekday(first);
  const x = toDate(first);
  const days = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate();
  const cells: Array<string | null> = Array.from({ length: lead }, () => null);
  for (let i = 0; i < days; i++) cells.push(addDays(first, i));
  while (cells.length % 7) cells.push(null);
  return cells;
}
function chunk<T>(a: T[], n: number): T[][] {
  return Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
}

/* ── 문구 ────────────────────────────────────────────────────────── */

const fmt = (opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("ko-KR", { ...opts, timeZone: "UTC" });

function monthTitle(first: string) {
  return fmt({ year: "numeric", month: "long" }).format(toDate(first));
}
/** "5월 1일 (토)" */
function shortDay(d: string) {
  const date = toDate(d);
  return `${fmt({ month: "long", day: "numeric" }).format(date)} (${fmt({ weekday: "short" }).format(date)})`;
}
/** "5월 1일 (토) – 5월 3일 (월)" (같은 날이면 하나만) */
export function rangeText(r: DateRange) {
  return r.start === r.end ? shortDay(r.start) : `${shortDay(r.start)} – ${shortDay(r.end)}`;
}
/** "2박 3일" / "당일" */
export function nightsText(r: DateRange) {
  const days = Math.round((toDate(r.end).getTime() - toDate(r.start).getTime()) / 86_400_000) + 1;
  return days === 1 ? "당일" : `${days - 1}박 ${days}일`;
}
function dayLabel(
  d: string,
  s: { isStart: boolean; isEnd: boolean; inRange: boolean; today: boolean },
) {
  const full = fmt({ year: "numeric", month: "long", day: "numeric", weekday: "long" }).format(
    toDate(d),
  );
  const tags = [
    s.today && "오늘",
    s.isStart && "시작일",
    s.isEnd && "종료일",
    s.inRange && "기간에 포함",
  ].filter(Boolean);
  return tags.length ? `${full}, ${tags.join(", ")}` : full;
}
