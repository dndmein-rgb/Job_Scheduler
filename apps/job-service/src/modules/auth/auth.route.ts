import { Router } from "express";
import type { Request } from "express";
import { asyncHandler, AppError } from "@job-platform/shared-utils";
import { requireAuth, authOf } from "../../middlewares/auth.middleware.js";
import { validateBody } from "../../middlewares/validate.middleware.js";
import { createRateLimiter } from "../../middlewares/rate-limit.middleware.js";
import {
  loginSchema,
  resendVerificationSchema,
  signupSchema,
  verifyEmailSchema,
  type LoginInput,
  type ResendVerificationInput,
  type SignupInput,
  type VerifyEmailInput,
} from "./auth.schema.js";
import { authService } from "./auth.service.js";
import {
  clearRefreshCookie,
  readRefreshCookie,
  setRefreshCookie,
} from "./auth.cookies.js";

const loginLimiter = createRateLimiter({
  windowMs: 15 * 60_000,
  limit: 10,
  prefix: "auth-login",
  error: { code: "LOGIN_RATE_LIMITED", message: "Too many login attempts. Try later." },
});

const signupLimiter = createRateLimiter({
  windowMs: 60 * 60_000,
  limit: 5,
  prefix: "auth-signup",
  error: { code: "SIGNUP_RATE_LIMITED", message: "Too many signups from this address. Try later." },
});

const resendLimiter = createRateLimiter({
  windowMs: 60 * 60_000,
  limit: 5,
  prefix: "auth-resend",
  error: { code: "RESEND_RATE_LIMITED", message: "Too many requests. Try later." },
});

const refreshLimiter = createRateLimiter({
  windowMs: 60_000,
  limit: 60,
  prefix: "auth-refresh",
  error: { code: "REFRESH_RATE_LIMITED", message: "Too many refresh attempts." },
});

const router = Router();

router.post(
  "/signup",
  signupLimiter,
  validateBody(signupSchema),
  asyncHandler(async (req, res) => {
    await authService.signup(req.body as SignupInput);
    // No session yet: the user must verify their email first.
    res.status(201).json({
      success: true,
      data: { message: "Account created. Check your email to verify it." },
    });
  }),
);

router.post(
  "/verify-email",
  validateBody(verifyEmailSchema),
  asyncHandler(async (req, res) => {
    await authService.verifyEmail(req.body as VerifyEmailInput);
    res.status(200).json({ success: true, data: { verified: true } });
  }),
);

router.post(
  "/resend-verification",
  resendLimiter,
  validateBody(resendVerificationSchema),
  asyncHandler(async (req, res) => {
    await authService.resendVerification(req.body as ResendVerificationInput);
    // Same response whether or not the account exists.
    res.status(200).json({
      success: true,
      data: { message: "If that account exists and is unverified, a new link was sent." },
    });
  }),
);

router.post(
  "/login",
  loginLimiter,
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const session = await authService.login(req.body as LoginInput);
    setRefreshCookie(res, session.refreshToken);
    res.status(200).json({
      success: true,
      data: { token: session.accessToken, expiresIn: session.expiresIn },
    });
  }),
);

router.post(
  "/refresh",
  refreshLimiter,
  asyncHandler(async (req, res) => {
    const raw = readRefreshCookie(req);
    if (!raw) throw new AppError("UNAUTHORIZED", "No active session", 401);

    const session = await authService.refresh(raw);
    setRefreshCookie(res, session.refreshToken);
    res.status(200).json({
      success: true,
      data: { token: session.accessToken, expiresIn: session.expiresIn },
    });
  }),
);

router.post(
  "/logout",
  asyncHandler(async (req, res) => {
    await authService.logout(readRefreshCookie(req));
    clearRefreshCookie(res);
    res.status(200).json({ success: true, data: { loggedOut: true } });
  }),
);

router.get(
  "/me",
  requireAuth,
  asyncHandler(async (req: Request, res) => {
    const me = await authService.me(authOf(req).userId);
    res.status(200).json({ success: true, data: me });
  }),
);

export default router;