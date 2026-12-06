import { ChevronRight, type LucideIcon } from "lucide-react";
import {
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useRef,
} from "react";
import { Link } from "react-router";
import { cn } from "./cn.ts";

/*
 * 버튼 아래에 붙어 뜨는 메뉴(케밥 ⋯ 등).
 * 브라우저 Popover API(popover="auto"): 맨 위 레이어에 떠서 가려지지 않고, 바깥 클릭·Esc로 닫힌다.
 * 열 때 버튼 위치를 재서 버튼 바로 아래, 오른쪽 끝을 버튼에 맞춘다(창 크기가 바뀌면 닫는다).
 * 키보드: 열리면 첫 항목에 포커스, 위/아래·Home/End로 이동, Enter로 고르기, Tab이면 닫힘.
 *
 * 하위 메뉴(items가 있는 항목): 메뉴 옆에 뜨는 두 번째 popover(메뉴 안에 있어 메뉴는 열린 채로 남는다).
 * 마우스처럼 hover가 되는 기기는 올리면 열리고 벗어나면 잠깐 뒤 닫힌다. 터치는 눌러서 열고 닫는다.
 * 키보드는 →·Enter·Space로 열고 ←·Esc로 닫아 원래 항목으로 돌아간다.
 * 자리는 메뉴 오른쪽 → 왼쪽 → (양쪽 다 좁으면) 항목 바로 아래에 겹쳐서.
 */

type MenuLeaf = {
  label: string;
  icon: LucideIcon;
  /** 오른쪽에 붙는 작은 설명 */
  hint?: string;
  tone?: "default" | "danger";
} & ({ to: string; onSelect?: never } | { onSelect: () => void; to?: never });

/** 하위 메뉴를 여는 항목 (하위 메뉴 안에는 한 단계만) */
type MenuGroup = {
  label: string;
  icon: LucideIcon;
  hint?: string;
  items: MenuLeaf[];
  tone?: never;
  to?: never;
  onSelect?: never;
};

export type MenuItem = MenuLeaf | MenuGroup;

const isGroup = (item: MenuItem): item is MenuGroup => "items" in item && item.items !== undefined;

/** hover가 되는 기기 (마우스·트랙패드). 터치는 눌러서 하위 메뉴를 연다 */
const canHover = () =>
  typeof window !== "undefined" && window.matchMedia("(hover: hover) and (pointer: fine)").matches;

const itemClass = (tone: MenuLeaf["tone"]) =>
  cn(
    "flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-label font-semibold outline-none transition-colors duration-150",
    tone === "danger"
      ? "text-danger-ink hover:bg-danger-soft focus-visible:bg-danger-soft"
      : "text-ink hover:bg-subtle focus-visible:bg-subtle aria-expanded:bg-subtle",
  );

/** 한 단계 항목들 사이 이동 (위/아래·Home/End). 처리했으면 true */
function moveFocus(e: KeyboardEvent, items: HTMLElement[]): boolean {
  const i = items.indexOf(document.activeElement as HTMLElement);
  const go = (n: number) => {
    e.preventDefault();
    items[(n + items.length) % items.length]?.focus();
  };
  if (e.key === "ArrowDown") go(i + 1);
  else if (e.key === "ArrowUp") go(i - 1);
  else if (e.key === "Home") go(0);
  else if (e.key === "End") go(items.length - 1);
  else return false;
  return true;
}

/** 한 단계 항목들 (0: 첫 단계, 1: 하위 메뉴) */
function levelItems(root: HTMLElement | null | undefined, level: 0 | 1): HTMLElement[] {
  return [...(root?.querySelectorAll<HTMLElement>(`[data-menu-level="${level}"]`) ?? [])];
}

/** 하위 메뉴 자리: 메뉴 오른쪽 → 왼쪽 → (양쪽 다 좁으면) 항목 바로 아래에 겹쳐서 */
function placeSubmenu(
  sub: HTMLElement,
  trigger: RefObject<HTMLElement | null>,
  menu: RefObject<HTMLElement | null>,
) {
  const t = trigger.current?.getBoundingClientRect();
  const m = menu.current?.getBoundingClientRect();
  if (!t || !m) return;
  const w = sub.offsetWidth;
  const h = sub.offsetHeight;
  const gap = 4;
  const edge = 8;
  let left: number;
  let top = Math.max(edge, Math.min(t.top - 6, window.innerHeight - h - edge));
  if (m.right + gap + w <= window.innerWidth - edge) left = m.right + gap;
  else if (m.left - gap - w >= edge) left = m.left - gap - w;
  else {
    left = Math.max(edge, m.right - w);
    top = Math.min(t.bottom + gap, window.innerHeight - h - edge);
  }
  sub.style.left = `${left}px`;
  sub.style.top = `${top}px`;
}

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
      if (open) levelItems(pop, 0)[0]?.focus();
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

  /** 열린 하위 메뉴를 닫는다 (다른 항목에 마우스를 올리면) */
  function closeSubmenus() {
    for (const sub of popRef.current?.querySelectorAll<HTMLElement>(
      "[data-submenu]:popover-open",
    ) ?? []) {
      sub.hidePopover();
    }
  }

  function close(returnFocus = true) {
    popRef.current?.hidePopover();
    if (returnFocus) buttonRef.current?.focus();
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (moveFocus(e, levelItems(popRef.current, 0))) return;
    if (e.key === "Tab") close(false);
  }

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
        {items.map((item) =>
          isGroup(item) ? (
            <Submenu
              key={item.label}
              group={item}
              menuRef={popRef}
              onSelected={() => close(false)}
            />
          ) : (
            <LeafItem
              key={item.label}
              item={item}
              level={0}
              onPointerEnter={() => canHover() && closeSubmenus()}
              onSelected={() => close(false)}
            />
          ),
        )}
      </div>
    </>
  );
}

function ItemContent({ item, trailing }: { item: MenuItem; trailing?: ReactNode }) {
  return (
    <>
      <item.icon
        size={18}
        aria-hidden
        className={cn("shrink-0", item.tone !== "danger" && "text-ink-3")}
      />
      <span className="flex-1">{item.label}</span>
      {item.hint && <span className="text-caption font-normal text-ink-3">{item.hint}</span>}
      {trailing}
    </>
  );
}

function LeafItem({
  item,
  level,
  onPointerEnter,
  onSelected,
}: {
  item: MenuLeaf;
  level: 0 | 1;
  onPointerEnter?: () => void;
  onSelected: () => void;
}) {
  const common = {
    role: "menuitem",
    tabIndex: -1,
    "data-menu-level": level,
    onPointerEnter,
    className: itemClass(item.tone),
  } as const;
  return item.to ? (
    <Link to={item.to} {...common} onClick={onSelected}>
      <ItemContent item={item} />
    </Link>
  ) : (
    <button
      type="button"
      {...common}
      onClick={() => {
        onSelected();
        item.onSelect?.();
      }}
    >
      <ItemContent item={item} />
    </button>
  );
}

/** 하위 메뉴를 여는 항목 + 메뉴 옆에 뜨는 하위 메뉴 */
function Submenu({
  group,
  menuRef,
  onSelected,
}: {
  group: MenuGroup;
  menuRef: RefObject<HTMLDivElement | null>;
  onSelected: () => void;
}) {
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const subRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const sub = subRef.current;
    if (!sub) return;
    const onToggle = (e: Event) => {
      const open = (e as ToggleEvent).newState === "open";
      triggerRef.current?.setAttribute("aria-expanded", String(open));
      if (open) {
        placeSubmenu(sub, triggerRef, menuRef);
      } else if (sub.contains(document.activeElement) || document.activeElement === document.body) {
        triggerRef.current?.focus();
      }
    };
    sub.addEventListener("toggle", onToggle);
    return () => {
      sub.removeEventListener("toggle", onToggle);
      window.clearTimeout(closeTimer.current);
    };
  }, [menuRef]);

  const isOpen = () => subRef.current?.matches(":popover-open") ?? false;
  const open = () => {
    window.clearTimeout(closeTimer.current);
    if (!isOpen()) subRef.current?.showPopover();
  };
  const closeSoon = () => {
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => subRef.current?.hidePopover(), 200);
  };
  const subItems = () => levelItems(subRef.current, 1);
  const openAndFocus = () => {
    open();
    subItems()[0]?.focus();
  };

  function onTriggerKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key === "ArrowRight" || e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      e.stopPropagation();
      openAndFocus();
    }
  }

  function onSubKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    e.stopPropagation();
    if (moveFocus(e, subItems())) return;
    if (e.key === "ArrowLeft" || e.key === "Escape") {
      e.preventDefault();
      subRef.current?.hidePopover();
      triggerRef.current?.focus();
    } else if (e.key === "Tab") {
      menuRef.current?.hidePopover();
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        role="menuitem"
        tabIndex={-1}
        data-menu-level={0}
        aria-haspopup="menu"
        aria-expanded="false"
        aria-controls={id}
        onPointerEnter={() => canHover() && open()}
        onPointerLeave={() => canHover() && closeSoon()}
        onClick={() => {
          // 마우스는 이미 hover로 열려 있으니 그대로 두고, 터치는 눌러서 열고 닫는다
          if (!isOpen()) openAndFocus();
          else if (!canHover()) subRef.current?.hidePopover();
        }}
        onKeyDown={onTriggerKeyDown}
        className={itemClass("default")}
      >
        <ItemContent
          item={group}
          trailing={<ChevronRight size={16} aria-hidden className="shrink-0 text-ink-3" />}
        />
      </button>
      <div
        ref={subRef}
        id={id}
        popover="auto"
        role="menu"
        aria-label={group.label}
        tabIndex={-1}
        data-submenu
        onKeyDown={onSubKeyDown}
        onPointerEnter={() => canHover() && open()}
        onPointerLeave={() => canHover() && closeSoon()}
        className="menu-pop fixed inset-auto m-0 min-w-44 rounded-lg border border-line bg-bg p-1.5 text-ink shadow-overlay"
      >
        {group.items.map((item) => (
          <LeafItem key={item.label} item={item} level={1} onSelected={onSelected} />
        ))}
      </div>
    </>
  );
}
