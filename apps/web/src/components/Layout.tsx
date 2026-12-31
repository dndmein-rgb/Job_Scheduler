import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../auth/auth.context";
import { useLiveStream } from "../api/useLiveStream";

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `block rounded-lg px-3 py-2 text-sm ${
    isActive ? "bg-indigo-600 text-white" : "text-slate-300 hover:bg-slate-800"
  }`;

export function Layout() {
  const { user, logout } = useAuth();
  const isAdmin = user?.role === "ADMIN";

  // Pushes live stats to admins. Pages still poll as a fallback.
  useLiveStream(isAdmin);

  return (
    <div className="flex min-h-screen">
      <aside className="flex w-56 flex-col border-r border-slate-800 bg-slate-900 p-4">
        <div className="mb-6 text-lg font-semibold tracking-tight">Job Platform</div>

        <nav className="flex flex-1 flex-col gap-1">
          <NavLink to="/" end className={linkClass}>Dashboard</NavLink>
          <NavLink to="/jobs" className={linkClass}>Jobs</NavLink>
          <NavLink to="/jobs/new" className={linkClass}>Create job</NavLink>
          <NavLink to="/dead-letter" className={linkClass}>Dead letter</NavLink>
          <NavLink to="/workers" className={linkClass}>Workers</NavLink>
          <NavLink to="/queues" className={linkClass}>Queues</NavLink>
          <NavLink to="/system" className={linkClass}>System</NavLink>
          {isAdmin && (
            <>
              <NavLink to="/tenants" className={linkClass}>Tenants</NavLink>
              <NavLink to="/schedules" className={linkClass}>Schedules</NavLink>
              <NavLink to="/users" className={linkClass}>Users</NavLink>
            </>
          )}
        </nav>

        <div className="space-y-2 border-t border-slate-800 pt-4 text-xs">
          <div className="truncate text-slate-300" title={user?.email}>
            {user?.email}
          </div>
          <div className="text-slate-500">{user?.role}</div>
          <button
            onClick={() => void logout()}
            className="w-full rounded-lg border border-slate-700 px-3 py-1.5 text-slate-300 hover:bg-slate-800"
          >
            Sign out
          </button>
        </div>
      </aside>
      <main className="flex-1 p-6">
        <Outlet />
      </main>
    </div>
  );
}