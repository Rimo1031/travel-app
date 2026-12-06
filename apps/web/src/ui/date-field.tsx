import { CalendarDays } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "./button.tsx";
import { CalendarGrid, localToday, shortDay } from "./calendar.tsx";
import { cn } from "./cn.ts";
import { Dialog } from "./dialog.tsx";

/*
 * 날짜 하나 고르기 (브라우저 기본 date 입력 대신). 기간 고르기(DateRangeField)와 같은 칸·달력·키보드.
 * 칸을 누르면 달력(Dialog: 모바일 아래 시트, 데스크톱 가운데)이 뜨고, 날짜를 누르면 바로 고르고 닫힌다.
 * 아래 줄: '오늘'(고를 수 있을 때), 선택 칸이면 '지우기'.
 */

export function DateField({
  label,
  value,
  onChange,
  optional = false,
  hint,
  error,
  min,
  max,
  placeholder = "날짜를 골라 주세요",
}: {
  label: string;
  /** "YYYY-MM-DD" 또는 null(비어 있음) */
  value: string | null;
  onChange: (v: string | null) => void;
  /** 라벨에 "(선택)"을 붙이고 '지우기'를 보인다 */
  optional?: boolean;
  hint?: string;
  error?: string;
  /** 고를 수 있는 가장 이른·늦은 날 */
  min?: string;
  max?: string;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const today = localToday();
  const allowed = (d: string) => (!min || d >= min) && (!max || d <= max);

  function done(v: string | null) {
    onChange(v);
    setOpen(false);
  }

  return (
    <div className="flex flex-col gap-1.5">
      <span id={`${id}-label`} className="text-label font-medium text-ink-2">
        {label}
        {optional && <span className="font-normal text-ink-3"> (선택)</span>}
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
          {value ? shortDay(value) : placeholder}
        </span>
      </button>
      {(error || hint) && (
        <p
          id={`${id}-msg`}
          className={cn("text-caption", error ? "text-danger-ink" : "text-ink-3")}
        >
          {error ?? hint}
        </p>
      )}
      <Dialog open={open} onClose={() => setOpen(false)} label={label}>
        {open && (
          <div className="pt-1">
            <p className="pr-8 text-subtitle font-semibold text-ink">{label}</p>
            <p className="mt-0.5 text-label text-ink-3">날짜를 누르면 바로 골라져요</p>
            <CalendarGrid
              initialFocus={value ?? (allowed(today) ? today : (min ?? max ?? today))}
              onPick={(d) => allowed(d) && done(d)}
              cell={(d) => ({
                selected: d === value,
                disabled: !allowed(d),
                tags: [d === value && "고른 날"],
              })}
            />
            <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-4">
              <p className="tabular min-w-0 text-label text-ink-2">
                {value ? (
                  <span className="font-semibold text-ink">{shortDay(value)}</span>
                ) : (
                  <span className="text-ink-3">아직 고르지 않았어요</span>
                )}
              </p>
              <div className="flex shrink-0 items-center gap-1">
                {optional && value && (
                  <Button variant="ghost" onClick={() => done(null)}>
                    지우기
                  </Button>
                )}
                {allowed(today) && (
                  <Button variant="secondary" onClick={() => done(today)}>
                    오늘
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
