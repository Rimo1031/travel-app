import { CalendarDays, House, MessageCircle } from "lucide-react";
import { NavLink, Outlet } from "react-router";
import { cn } from "../ui/cn.ts";

const nav = [
  { to: "/", label: "홈", Icon: House, end: true },
  { to: "/trips/example", label: "일정", Icon: CalendarDays, end: false },
  { to: "/chat", label: "AI 비서", Icon: MessageCircle, end: false },
];

export function Layout() {
  return (
    <div className="min-h-dvh pb-16 md:pb-0">
      <header className="sticky top-0 z-10 border-b border-line bg-bg/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-5 md:px-8">
          <NavLink to="/" className="-m-1 rounded-sm p-1">
            <img src="/brand/wordmark.svg" alt="Tripin" className="h-6 w-auto" />
          </NavLink>
          <nav aria-label="주 메뉴" className="hidden gap-1 md:flex">
            {nav.map(({ to, label, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn(
                    "rounded-sm px-3 py-1.5 text-label font-semibold transition-colors duration-150",
                    isActive
                      ? "bg-primary-soft text-primary-ink"
                      : "text-ink-2 hover:bg-subtle hover:text-ink",
                  )
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <Outlet />

      {/* 모바일 하단 탭 */}
      <nav
        aria-label="주 메뉴"
        className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-3 border-t border-line bg-bg pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {nav.map(({ to, label, Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cn(
                "flex h-16 flex-col items-center justify-center gap-1 text-caption font-medium transition-colors duration-150",
                isActive ? "text-primary" : "text-ink-3",
              )
            }
          >
            <Icon size={22} aria-hidden />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
