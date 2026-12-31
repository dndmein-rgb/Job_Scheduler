import { createHash, randomBytes } from "node:crypto";

/** 256-bit random value, URL-safe. This is what the client holds. */
export function randomToken(): string {
  return randomBytes(32).toString("base64url");
}

/** The DB stores only this hash, so a leaked table can't be replayed. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}