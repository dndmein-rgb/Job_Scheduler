import type { Request, Response } from "express";
import { config } from "../../config/index.js";

export const REFRESH_COOKIE_NAME = "refresh_token";
export const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const isProd = config.NODE_ENV === "production";

export function setRefreshCookie(res: Response, token: string): void {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isProd,
    // Lax works here because localhost:5173 and localhost:3010 are same-site.
    // For a split-domain production deploy, use sameSite "none" with secure true.
    sameSite: "lax",
    path: "/auth", // sent only to auth endpoints
    maxAge: REFRESH_TTL_MS,
  });
}

export function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/auth",
  });
}

/** Reads the cookie without a cookie-parser dependency. */
export function readRefreshCookie(req: Request): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === REFRESH_COOKIE_NAME) {
      return decodeURIComponent(rest.join("="));
    }
  }
  return null;
}