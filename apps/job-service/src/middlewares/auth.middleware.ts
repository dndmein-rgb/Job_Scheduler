import type { Request, RequestHandler } from "express";
import { SignJWT, jwtVerify } from "jose";
import { AppError } from "@job-platform/shared-utils";
import { config } from "../config/index.js";

export type Role = "ADMIN" | "USER";

export type AuthContext = {
  userId: string;
  tenantId: string;
  role: Role;
};

// Keys are read once at boot; config validation already guarantees the length.
const secret = new TextEncoder().encode(config.JWT_SECRET);

function isRole(value: unknown): value is Role {
  return value === "ADMIN" || value === "USER";
}

export async function signToken(ctx: AuthContext): Promise<string> {
  return new SignJWT({ tenantId: ctx.tenantId, role: ctx.role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(ctx.userId)
    .setIssuer(config.JWT_ISSUER)
    .setAudience(config.JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime("15m")
    .sign(secret);
}

export async function verifyToken(token: string): Promise<AuthContext> {
  // Pinning `algorithms` prevents the classic "alg: none" / algorithm-confusion attacks.
  const { payload } = await jwtVerify(token, secret, {
    algorithms: ["HS256"],
    issuer: config.JWT_ISSUER,
    audience: config.JWT_AUDIENCE,
  });

  // Claims are untrusted input even after the signature checks out.
  const { tenantId, role } = payload as { tenantId?: unknown; role?: unknown };
  if (typeof payload.sub !== "string" || typeof tenantId !== "string" || !isRole(role)) {
    throw new Error("Malformed token claims");
  }
  return { userId: payload.sub, tenantId, role };
}

export const requireAuth: RequestHandler = async (req, _res, next) => {
  const header = req.header("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : null;

  if (!token) {
    next(new AppError("UNAUTHORIZED", "Missing bearer token", 401));
    return;
  }
  try {
    req.auth = await verifyToken(token);
    next();
  } catch {
    next(new AppError("UNAUTHORIZED", "Invalid or expired token", 401));
  }
};

export const requireAdmin: RequestHandler = (req, _res, next) => {
  if (req.auth?.role !== "ADMIN") {
    next(new AppError("FORBIDDEN", "Admin role required", 403));
    return;
  }
  next();
};

/** Typed accessor for handlers mounted behind requireAuth. No `!` needed. */
export function authOf(req: Request): AuthContext {
  if (!req.auth) throw new AppError("UNAUTHORIZED", "Not authenticated", 401);
  return req.auth;
}