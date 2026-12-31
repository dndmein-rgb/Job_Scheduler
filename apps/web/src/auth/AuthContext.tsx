import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  apiFetch,
  refreshSession,
  setToken,
  setUnauthorizedHandler,
} from "../api/client";
import { AuthContext } from "./auth.context";
import type { AuthStatus, Me } from "./auth.types";

type TokenResponse = { success: true; data: { token: string; expiresIn: number } };
type MeResponse = { success: true; data: Me };
type MessageResponse = { success: true; data: { message: string } };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [user, setUser] = useState<Me | null>(null);

  const loadMe = useCallback(async () => {
    const res = await apiFetch<MeResponse>("/auth/me");
    setUser(res.data);
    setStatus("authenticated");
  }, []);

  // On page load, restore the session from the refresh cookie.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setToken(null);
      setUser(null);
      setStatus("anonymous");
    });

    (async () => {
      if (await refreshSession()) {
        try {
          await loadMe();
          return;
        } catch {
          // fall through to anonymous
        }
      }
      setStatus("anonymous");
    })();
  }, [loadMe]);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await apiFetch<TokenResponse>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      setToken(res.data.token);
      await loadMe();
    },
    [loadMe],
  );

  const signup = useCallback(async (email: string, password: string) => {
    const res = await apiFetch<MessageResponse>("/auth/signup", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    // Signup doesn't log in. The user has to verify their email first.
    return res.data.message;
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiFetch("/auth/logout", { method: "POST" });
    } catch {
      // Clear local state even if the request fails.
    }
    setToken(null);
    setUser(null);
    setStatus("anonymous");
  }, []);

  const value = useMemo(
    () => ({ status, user, login, signup, logout }),
    [status, user, login, signup, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}