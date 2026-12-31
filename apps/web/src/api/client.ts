const BASE = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:3010";

// Access token lives in memory only. The refresh token is an httpOnly cookie that JS can't read.
let token: string | null = null;
let onUnauthorized: (() => void) | null = null;
let refreshing: Promise<boolean> | null = null;

export function setToken(next: string | null): void {
  token = next;
}

export function getToken(): string | null {
  return token;
}

export function setUnauthorizedHandler(fn: () => void): void {
  onUnauthorized = fn;
}

/**
 * Trades the refresh cookie for a new access token.
 * Concurrent callers share one in-flight request, so a burst of 401s causes a single refresh.
 */
export function refreshSession(): Promise<boolean> {
  if (!refreshing) {
    refreshing = (async () => {
      try {
        const res = await fetch(`${BASE}/auth/refresh`, {
          method: "POST",
          credentials: "include",
        });
        if (!res.ok) {
          token = null;
          return false;
        }
        const json = (await res.json()) as { data: { token: string } };
        token = json.data.token;
        return true;
      } catch {
        token = null;
        return false;
      } finally {
        refreshing = null;
      }
    })();
  }
  return refreshing;
}

/** Returns the full JSON envelope ({ success, data, meta }). */
export async function apiFetch<T = unknown>(
  path: string,
  init: RequestInit = {},
  retried = false,
): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers,
    credentials: "include",
  });

  // A 401 on a normal call usually means the access token expired. Refresh once and retry.
  // Auth endpoints are excluded to avoid loops.
  if (res.status === 401 && !retried && !path.startsWith("/auth/")) {
    if (await refreshSession()) {
      return apiFetch<T>(path, init, true);
    }
    onUnauthorized?.();
  }

  const json = await res.json();
  if (!res.ok) {
    throw new Error(json?.error?.message ?? `HTTP ${res.status}`);
  }
  return json as T;
}

/** Downloads a file that needs the Bearer token (e.g. a report) and triggers a browser save. */
export async function downloadFile(path: string, filename: string): Promise<void> {
  const send = () =>
    fetch(`${BASE}${path}`, {
      credentials: "include",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });

  let res = await send();
  if (res.status === 401 && (await refreshSession())) {
    res = await send();
  }
  if (!res.ok) throw new Error(`Download failed (HTTP ${res.status})`);

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}