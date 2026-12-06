import { Check, ChevronDown, type LucideIcon } from "lucide-react";
import { type KeyboardEvent, useEffect, useId, useRef } from "react";
import { cn } from "./cn.ts";

/*
 * 짧은 목록에서 하나 고르기 (브라우저 기본 select 대신).
 * 버튼 아래에 목록이 뜬다(Popover API: 맨 위 레이어, 바깥 클릭·Esc로 닫힘, 시트 안에서도 가려지지 않음).
 * 키보드: 열리면 고른 항목에 포커스, 위/아래·Home/End 이동, Enter·Space 고르기, Tab이면 닫힘.
 * 항목이 수백 개인 목록(시간대 등)에는 쓰지 않는다.
 */

export type SelectOption<T extends string> = { value: T; label: string; icon?: LucideIcon };

export function SelectMenu<T extends string>({
  value,
  options,
  onChange,
  label,
  size = "md",
  block = false,
  className,
}: {
  /** 입력칸처럼 전체 폭·48px (폼 필드용) */
  block?: boolean;
  value: T;
  options: SelectOption<T>[];
  onChange: (v: T) => void;
  /** 스크린리더용 이름 (예: "한림공원 분류") */
  label: string;
  /** lg는 56px (큰 금액 입력 옆), field는 48px (입력칸 옆에 나란히) */
  size?: "sm" | "md" | "lg" | "field";
  className?: string;
}) {
  const id = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const current = options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    const pop = popRef.current;
    if (!pop) return;
    // 버튼 아래에 붙이고, 아래 공간이 모자라면 위로 펼친다. 왼쪽은 버튼에 맞추되 화면 밖이면 안으로.
    const place = () => {
      const r = buttonRef.current?.getBoundingClientRect();
      if (!r) return;
      const width = Math.max(r.width, 160);
      pop.style.minWidth = `${width}px`;
      const h = pop.offsetHeight;
      const below = window.innerHeight - r.bottom - 8;
      pop.style.top = `${h && h > below && r.top > below ? r.top - h - 4 : r.bottom + 4}px`;
      pop.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - width - 8))}px`;
    };
    const onBeforeToggle = (e: Event) => {
      if ((e as ToggleEvent).newState === "open") place();
    };
    const onToggle = (e: Event) => {
      const open = (e as ToggleEvent).newState === "open";
      buttonRef.current?.setAttribute("aria-expanded", String(open));
      if (open) {
        place(); // 열린 뒤 실제 크기로 다시 맞춘다 (위로 펼치기)
        (
          pop.querySelector<HTMLElement>('[aria-selected="true"]') ??
          pop.querySelector<HTMLElement>('[role="option"]')
        )?.focus();
      }
    };
    const onResize = () => pop.hidePopover();
    pop.addEventListener("beforetoggle", onBeforeToggle);
    pop.addEventListener("toggle", onToggle);
    window.addEventListener("resize", onResize);
    return () => {
      pop.removeEventListener("beforetoggle", onBeforeToggle);
      pop.removeEventListener("toggle", onToggle);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  function choose(v: T) {
    onChange(v);
    popRef.current?.hidePopover();
    buttonRef.current?.focus();
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const all = [...(popRef.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])];
    const i = all.indexOf(document.activeElement as HTMLElement);
    const go = (n: number) => {
      e.preventDefault();
      all[(n + all.length) % all.length]?.focus();
    };
    if (e.key === "ArrowDown") go(i + 1);
    else if (e.key === "ArrowUp") go(i - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(all.length - 1);
    else if (e.key === "Tab") popRef.current?.hidePopover();
  }

  const Icon = current?.icon;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={`${label}: ${current?.label ?? ""}`}
        aria-haspopup="listbox"
        aria-expanded="false"
        aria-controls={id}
        popoverTarget={id}
        className={cn(
          "inline-flex shrink-0 items-center gap-1.5 rounded-md border border-line-control bg-bg transition-colors duration-150 hover:border-ink-3",
          block
            ? "h-12 w-full px-3.5 text-body text-ink"
            : cn(
                "font-semibold text-ink-2 hover:text-ink",
                size === "sm"
                  ? "h-8 pr-2 pl-2.5 text-caption"
                  : size === "lg"
                    ? "h-14 pr-3 pl-3.5 text-body"
                    : size === "field"
                      ? "h-12 pr-3 pl-3.5 text-body"
                      : "h-10 pr-2.5 pl-3 text-label",
              ),
          className,
        )}
      >
        {Icon && (
          <Icon size={size === "sm" ? 14 : 16} aria-hidden className="shrink-0 text-ink-3" />
        )}
        <span className={cn("whitespace-nowrap", block && "flex-1 truncate text-left")}>
          {current?.label}
        </span>
        <ChevronDown size={size === "sm" ? 14 : 16} aria-hidden className="shrink-0 text-ink-3" />
      </button>
      <div
        ref={popRef}
        id={id}
        popover="auto"
        role="listbox"
        aria-label={label}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        className="menu-pop fixed inset-auto m-0 max-h-80 overflow-y-auto rounded-lg border border-line bg-bg p-1.5 text-ink shadow-overlay"
      >
        {options.map((o) => {
          const selected = o.value === value;
          return (
            <div
              key={o.value}
              role="option"
              tabIndex={-1}
              aria-selected={selected}
              onClick={() => choose(o.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  choose(o.value);
                }
              }}
              className={cn(
                "flex cursor-pointer items-center gap-2.5 rounded-md px-3 py-2 text-label font-semibold outline-none transition-colors duration-150 hover:bg-subtle focus-visible:bg-subtle",
                selected ? "text-primary-ink" : "text-ink",
              )}
            >
              {o.icon && (
                <o.icon
                  size={16}
                  aria-hidden
                  className={cn("shrink-0", selected ? "text-primary-ink" : "text-ink-3")}
                />
              )}
              <span className="flex-1 whitespace-nowrap">{o.label}</span>
              <Check
                size={16}
                aria-hidden
                className={cn("shrink-0", selected ? "opacity-100" : "opacity-0")}
              />
            </div>
          );
        })}
      </div>
    </>
  );
}
