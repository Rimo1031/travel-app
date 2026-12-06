import { ChevronLeft, ChevronRight } from "lucide-react";
import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { IconButton } from "./button.tsx";
import { cn } from "./cn.ts";

/*
 * 달력 한 달 칸 (기간 고르기·날짜 하나 고르기가 함께 쓴다).
 * 날짜는 "YYYY-MM-DD" 문자열(시간대 없는 날짜)로만 다룬다.
 * 키보드: 화살표 ±1일/±1주, Home/End 주의 처음/끝, PageUp/PageDown ±1달, Enter·Space 고르기.
 * 칸 모양(선택·띠·비활성)은 부르는 쪽이 cell()로 정한다.
 */

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

export type CalendarCell = {
  /** 꽉 찬 보라 원 (고른 날, 기간의 시작·끝) */
  selected?: boolean;
  disabled?: boolean;
  /** 칸(td)에 붙는 클래스 (기간의 연보라 띠 등) */
  tdClass?: string | false;
  /** 스크린리더에 덧붙일 상태 ("시작일" 등) */
  tags?: Array<string | false>;
};

export function CalendarGrid({
  initialFocus,
  cell,
  onPick,
  onHover,
}: {
  /** 처음 보일 달·키보드 포커스 날짜 */
  initialFocus: string;
  cell: (d: string) => CalendarCell;
  onPick: (d: string) => void;
  onHover?: (d: string | null) => void;
}) {
  const today = localToday();
  const [focus, setFocus] = useState(initialFocus);
  const [month, setMonth] = useState(monthOf(initialFocus));
  const gridRef = useRef<HTMLTableElement>(null);
  const keyboard = useRef(false);
  const titleId = useId();

  // 키보드로 옮긴 경우에만 포커스를 따라간다 (달을 넘기면 새 달의 그 날짜로)
  useEffect(() => {
    if (!keyboard.current) return;
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-date="${focus}"]`)?.focus();
  }, [focus]);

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
    <>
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
        onMouseLeave={() => onHover?.(null)}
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
                const c = cell(d);
                const full = fullDay(d);
                const tags = [d === today && "오늘", ...(c.tags ?? [])].filter(Boolean);
                return (
                  <td key={d} className={cn("relative h-11 p-0 text-center", c.tdClass)}>
                    <button
                      type="button"
                      data-date={d}
                      tabIndex={d === (monthOf(focus) === month ? focus : month) ? 0 : -1}
                      disabled={c.disabled}
                      aria-label={tags.length ? `${full}, ${tags.join(", ")}` : full}
                      aria-pressed={c.selected || undefined}
                      onClick={() => {
                        keyboard.current = false;
                        setFocus(d);
                        onPick(d);
                      }}
                      onKeyDown={(e) => onKeyDown(e, d)}
                      onMouseEnter={() => onHover?.(d)}
                      onFocus={() => onHover?.(d)}
                      className={cn(
                        "tabular relative z-10 mx-auto flex size-10 items-center justify-center rounded-full text-label transition-colors duration-150",
                        c.selected
                          ? "bg-primary font-bold text-white"
                          : c.disabled
                            ? "text-ink-disabled"
                            : cn("text-ink hover:bg-subtle", weekday(d) === 0 && "text-danger-ink"),
                        d === today &&
                          !c.selected &&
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
    </>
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
/** 이 기기의 오늘 */
export function localToday() {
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
function fullDay(d: string) {
  return fmt({ year: "numeric", month: "long", day: "numeric", weekday: "long" }).format(toDate(d));
}
/** "5월 1일 (토)" */
export function shortDay(d: string) {
  const date = toDate(d);
  return `${fmt({ month: "long", day: "numeric" }).format(date)} (${fmt({ weekday: "short" }).format(date)})`;
}
/** 두 날짜 사이 일수 (b - a) */
export function daysBetween(a: string, b: string) {
  return Math.round((toDate(b).getTime() - toDate(a).getTime()) / 86_400_000);
}
