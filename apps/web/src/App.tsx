import type { ReactNode } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./auth/AuthContext";
import { useAuth } from "./auth/auth.context";
import { Layout } from "./components/Layout";
import { Login } from "./pages/Login";
import { Signup } from "./pages/Signup";
import { VerifyEmail } from "./pages/VerifyEmail";
import { Dashboard } from "./pages/Dashboard";
import { Jobs } from "./pages/Jobs";
import { CreateJob } from "./pages/CreateJob";
import { JobDetail } from "./pages/JobDetail";
import { DeadLetter } from "./pages/DeadLetter";
import { Workers } from "./pages/Workers";
import { Queues } from "./pages/Queues";
import { System } from "./pages/System";
import { Users } from "./pages/Users";
import { Tenants } from "./pages/Tenants";
import { Schedules } from "./pages/Schedules";

function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  if (status === "loading") {
    return <p className="p-6 text-slate-400">Loading…</p>;
  }
  return status === "authenticated" ? children : <Navigate to="/login" replace />;
}

function RequireAdmin({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  return user?.role === "ADMIN" ? children : <Navigate to="/" replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="login" element={<Login />} />
          <Route path="signup" element={<Signup />} />
          <Route path="verify-email" element={<VerifyEmail />} />
          <Route
            element={
              <RequireAuth>
                <Layout />
              </RequireAuth>
            }
          >
            <Route index element={<Dashboard />} />
            <Route path="jobs" element={<Jobs />} />
            <Route path="jobs/new" element={<CreateJob />} />
            <Route path="jobs/:id" element={<JobDetail />} />
            <Route path="dead-letter" element={<DeadLetter />} />
            <Route path="workers" element={<Workers />} />
            <Route path="queues" element={<Queues />} />
            <Route path="system" element={<System />} />
            <Route
              path="tenants"
              element={
                <RequireAdmin>
                  <Tenants />
                </RequireAdmin>
              }
            />
            <Route
              path="schedules"
              element={
                <RequireAdmin>
                  <Schedules />
                </RequireAdmin>
              }
            />
            <Route
              path="users"
              element={
                <RequireAdmin>
                  <Users />
                </RequireAdmin>
              }
            />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}