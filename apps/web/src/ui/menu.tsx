import type { LucideIcon } from "lucide-react";
import { type KeyboardEvent, useEffect, useId, useRef } from "react";
import { Link } from "react-router";
import { cn } from "./cn.ts";

/*
 * 버튼 아래에 붙어 뜨는 메뉴(케밥 ⋯ 등).
 * 브라우저 Popover API(popover="auto"): 맨 위 레이어에 떠서 가려지지 않고, 바깥 클릭·Esc로 닫힌다.
 * 열 때 버튼 위치를 재서 버튼 바로 아래, 오른쪽 끝을 버튼에 맞춘다(창 크기가 바뀌면 닫는다).
 * 키보드: 열리면 첫 항목에 포커스, 위/아래·Home/End로 이동, Enter로 고르기, Tab이면 닫힘.
 */

export type MenuItem = {
  label: string;
  icon: LucideIcon;
  /** 오른쪽에 붙는 작은 설명 */
  hint?: string;
  tone?: "default" | "danger";
} & ({ to: string; onSelect?: never } | { onSelect: () => void; to?: never });

export function Menu({
  label,
  icon: Icon,
  items,
}: {
  label: string;
  icon: LucideIcon;
  items: MenuItem[];
}) {
  const id = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const pop = popRef.current;
    if (!pop) return;
    const onBeforeToggle = (e: Event) => {
      if ((e as ToggleEvent).newState !== "open") return;
      const r = buttonRef.current?.getBoundingClientRect();
      if (!r) return;
      pop.style.top = `${r.bottom + 6}px`;
      pop.style.right = `${Math.max(8, window.innerWidth - r.right)}px`;
    };
    const onToggle = (e: Event) => {
      const open = (e as ToggleEvent).newState === "open";
      buttonRef.current?.setAttribute("aria-expanded", String(open));
      if (open) pop.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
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

  function close(returnFocus = true) {
    popRef.current?.hidePopover();
    if (returnFocus) buttonRef.current?.focus();
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const all = [...(popRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
    const i = all.indexOf(document.activeElement as HTMLElement);
    const go = (n: number) => {
      e.preventDefault();
      all[(n + all.length) % all.length]?.focus();
    };
    if (e.key === "ArrowDown") go(i + 1);
    else if (e.key === "ArrowUp") go(i - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(all.length - 1);
    else if (e.key === "Tab") close(false);
  }

  const itemClass = (tone: MenuItem["tone"]) =>
    cn(
      "flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-label font-semibold outline-none transition-colors duration-150",
      tone === "danger"
        ? "text-danger-ink hover:bg-danger-soft focus-visible:bg-danger-soft"
        : "text-ink hover:bg-subtle focus-visible:bg-subtle",
    );

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded="false"
        aria-controls={id}
        popoverTarget={id}
        className="inline-flex size-10 shrink-0 items-center justify-center rounded-md text-ink-2 transition-colors duration-150 hover:bg-subtle hover:text-ink active:bg-muted"
      >
        <Icon size={18} aria-hidden />
      </button>
      <div
        ref={popRef}
        id={id}
        popover="auto"
        role="menu"
        aria-label={label}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        className="menu-pop fixed inset-auto m-0 min-w-52 rounded-lg border border-line bg-bg p-1.5 text-ink shadow-overlay"
      >
        {items.map((item) => {
          const content = (
            <>
              <item.icon
                size={18}
                aria-hidden
                className={cn("shrink-0", item.tone !== "danger" && "text-ink-3")}
              />
              <span className="flex-1">{item.label}</span>
              {item.hint && (
                <span className="text-caption font-normal text-ink-3">{item.hint}</span>
              )}
            </>
          );
          return item.to ? (
            <Link
              key={item.label}
              to={item.to}
              role="menuitem"
              tabIndex={-1}
              onClick={() => close(false)}
              className={itemClass(item.tone)}
            >
              {content}
            </Link>
          ) : (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              tabIndex={-1}
              onClick={() => {
                close(false);
                item.onSelect?.();
              }}
              className={itemClass(item.tone)}
            >
              {content}
            </button>
          );
        })}
      </div>
    </>
  );
}
