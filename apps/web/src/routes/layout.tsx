import { useQuery, useQueryClient } from "@tanstack/react-query";
import { meSchema } from "@travel/shared";
import { CalendarDays, ChevronRight, House, LogOut, UsersRound } from "lucide-react";
import { useState } from "react";
import { Navigate, NavLink, Outlet, useNavigate } from "react-router";
import { ApiError, apiGet } from "../api.ts";
import { logout } from "../auth/login.ts";
import { Avatar } from "../ui/avatar.tsx";
import { Button } from "../ui/button.tsx";
import { cn } from "../ui/cn.ts";
import { Dialog } from "../ui/dialog.tsx";

const nav = [
  { to: "/", label: "홈", Icon: House, end: true },
  { to: "/trips", label: "여행", Icon: CalendarDays, end: false },
];

/** 로그인한 사람만 들어오는 화면들의 틀. 로그인하지 않았으면 /login으로 보낸다. */
export function Layout() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [profileOpen, setProfileOpen] = useState(false);
  const me = useQuery({
    queryKey: ["me"],
    queryFn: () => apiGet("/api/me", meSchema),
    retry: (count, err) => !(err instanceof ApiError && err.status === 401) && count < 2,
    staleTime: 5 * 60_000,
  });

  if (me.error instanceof ApiError && me.error.status === 401)
    return <Navigate to="/login" replace />;

  async function signOut() {
    await logout();
    queryClient.clear();
    navigate("/login", { replace: true });
  }

  return (
    <div className="min-h-dvh pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0">
      <header className="sticky top-0 z-10 border-b border-line bg-bg/95 pt-[env(safe-area-inset-top)] backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-5 md:px-8">
          <NavLink to="/" className="-m-1 rounded-sm p-1">
            <img src="/brand/wordmark.svg" alt="Tripin" className="h-6 w-auto" />
          </NavLink>
          <div className="flex items-center gap-1">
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
            <button
              type="button"
              aria-label="내 프로필"
              aria-haspopup="dialog"
              onClick={() => setProfileOpen(true)}
              className="ml-1 rounded-full p-1 transition-colors duration-150 hover:bg-subtle"
            >
              {me.data ? (
                <Avatar name={me.data.displayName} url={me.data.avatarUrl} size={32} />
              ) : (
                <span className="block size-8 rounded-full bg-muted" />
              )}
            </button>
          </div>
        </div>
      </header>

      <Outlet />

      {/* 모바일 하단 탭 */}
      <nav
        aria-label="주 메뉴"
        className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-2 border-t border-line bg-bg px-[max(env(safe-area-inset-left),env(safe-area-inset-right))] pb-[env(safe-area-inset-bottom)] md:hidden"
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
      <Dialog open={profileOpen} onClose={() => setProfileOpen(false)} label="내 프로필">
        {me.data && (
          <div className="flex flex-col items-center pt-3 text-center">
            <Avatar name={me.data.displayName} url={me.data.avatarUrl} size={72} />
            <p className="mt-3 text-title font-bold text-ink">{me.data.displayName}</p>
            <p className="text-label text-ink-3">{me.data.email}</p>
            <NavLink
              to="/family"
              onClick={() => setProfileOpen(false)}
              className="mt-5 flex w-full items-center gap-3 rounded-md bg-subtle px-4 py-3 text-left transition-colors duration-150 hover:bg-muted"
            >
              <UsersRound size={20} aria-hidden className="shrink-0 text-ink-3" />
              <span className="min-w-0 flex-1">
                <span className="block text-caption text-ink-3">가족</span>
                <span className="block truncate text-label font-semibold text-ink">
                  {me.data.familyName}
                </span>
              </span>
              <span className="text-label font-semibold text-ink-2">가족 정보</span>
              <ChevronRight size={18} aria-hidden className="shrink-0 text-ink-3" />
            </NavLink>
            <Button variant="ghost" icon={LogOut} block className="mt-3" onClick={signOut}>
              로그아웃
            </Button>
          </div>
        )}
      </Dialog>
    </div>
  );
}
