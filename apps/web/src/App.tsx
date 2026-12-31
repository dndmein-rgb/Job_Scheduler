import type { ReactNode } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { getToken, setUnauthorizedHandler } from "./api/client";
import { Layout } from "./components/Layout";
import { Login } from "./pages/Login";
import { Dashboard } from "./pages/Dashboard";
import { Jobs } from "./pages/Jobs";
import { CreateJob } from "./pages/CreateJob";
import { JobDetail } from "./pages/JobDetail";
import { DeadLetter } from "./pages/DeadLetter";
import { Workers } from "./pages/Workers";
import { Queues } from "./pages/Queues";
import { System } from "./pages/System";
import { Signup } from "./pages/Signup";

// A 401 from any request sends the user back to login.
setUnauthorizedHandler(() => {
  window.location.assign("/login");
});

function RequireAuth({ children }: { children: ReactNode }) {
  return getToken() ? children : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="login" element={<Login />} />
        <Route path="signup" element={<Signup />} />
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
        </Route>
      </Routes>
    </BrowserRouter>
  );
}