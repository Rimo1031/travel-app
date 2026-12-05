import { type KeyboardEvent, useRef } from "react";
import { cn } from "./cn.ts";

export type DayTab = { id: string; label: string; sublabel: string };

/**
 * 날짜 탭. 가로로 스크롤되며 좌우 화살표 키로 이동한다 (WAI-ARIA tabs 패턴).
 * 패널 쪽에는 role="tabpanel"과 aria-labelledby={`${idPrefix}-tab-${id}`}를 붙인다.
 */
export function DayTabs({
  tabs,
  value,
  onChange,
  idPrefix,
  label,
}: {
  tabs: DayTab[];
  value: string;
  onChange: (id: string) => void;
  idPrefix: string;
  label: string;
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  function onKeyDown(e: KeyboardEvent, index: number) {
    let next = index;
    if (e.key === "ArrowRight") next = (index + 1) % tabs.length;
    else if (e.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = tabs.length - 1;
    else return;
    e.preventDefault();
    const tab = tabs[next];
    if (!tab) return;
    onChange(tab.id);
    refs.current[next]?.focus();
  }

  return (
    <div role="tablist" aria-label={label} className="-mx-1 flex gap-1.5 overflow-x-auto px-1 py-1">
      {tabs.map((tab, i) => {
        const selected = tab.id === value;
        return (
          <button
            key={tab.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            id={`${idPrefix}-tab-${tab.id}`}
            role="tab"
            type="button"
            aria-selected={selected}
            aria-controls={`${idPrefix}-panel-${tab.id}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(
              "flex min-w-16 shrink-0 flex-col items-center rounded-md px-3 py-2 transition-colors duration-150",
              selected
                ? "bg-primary text-white"
                : "bg-subtle text-ink-2 hover:bg-muted hover:text-ink",
            )}
          >
            <span className="text-label font-semibold">{tab.label}</span>
            <span
              className={cn("tabular text-caption", selected ? "text-primary-soft" : "text-ink-3")}
            >
              {tab.sublabel}
            </span>
          </button>
        );
      })}
    </div>
  );
}
