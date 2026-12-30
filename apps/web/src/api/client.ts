const BASE = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:3010";

// Kept in memory on purpose: not readable by other scripts from localStorage.
// Tradeoff: a page reload logs the user out. See tradeoffs.
let token: string | null = null;
let onUnauthorized: (() => void) | null = null;

export function setToken(next: string | null): void {
  token = next;
}

export function getToken(): string | null {
  return token;
}

export function setUnauthorizedHandler(fn: () => void): void {
  onUnauthorized = fn;
}

/** Returns the full JSON envelope ({ success, data, meta }), as the pages expect. */
export async function apiFetch<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const res = await fetch(`${BASE}${path}`, { ...init, headers });
  const json = await res.json();

  if (res.status === 401) {
    token = null;
    onUnauthorized?.();
  }
  if (!res.ok) {
    throw new Error(json?.error?.message ?? `HTTP ${res.status}`);
  }
  return json as T;
}