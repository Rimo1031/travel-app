import { NavLink, Outlet } from "react-router";

export function Layout() {
  const link = ({ isActive }: { isActive: boolean }) =>
    isActive ? "font-semibold text-sky-700" : "text-slate-600 hover:text-slate-900";
  return (
    <div className="mx-auto max-w-3xl p-6">
      <nav className="mb-6 flex gap-4 border-b border-slate-200 pb-3">
        <NavLink to="/" end className={link}>
          홈
        </NavLink>
        <NavLink to="/trips/example" className={link}>
          일정
        </NavLink>
        <NavLink to="/chat" className={link}>
          채팅
        </NavLink>
      </nav>
      <Outlet />
    </div>
  );
}
