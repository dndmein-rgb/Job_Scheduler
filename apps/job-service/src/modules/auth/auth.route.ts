import { Router } from "express";
import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { asyncHandler, AppError } from "@job-platform/shared-utils";
import { config } from "../../config/index.js";
import { signToken } from "../../middlewares/auth.middleware.js";
import { validateBody } from "../../middlewares/validate.middleware.js";
import { createRateLimiter } from "../../middlewares/rate-limit.middleware.js";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

// Hash both sides first so the comparison is constant-time and lengths don't leak.
function safeEqual(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

// Brute-force protection. Note: passOnStoreError means this fails open if Redis is down.
const loginLimiter = createRateLimiter({
  windowMs: 15 * 60_000,
  limit: 10,
  prefix: "auth-login",
  error: { code: "LOGIN_RATE_LIMITED", message: "Too many login attempts. Try later." },
});

const router = Router();

router.post(
  "/login",
  loginLimiter,
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body as z.infer<typeof loginSchema>;

    // Evaluate both so timing doesn't reveal which field was wrong.
    const emailOk = safeEqual(email, config.AUTH_EMAIL);
    const passwordOk = safeEqual(password, config.AUTH_PASSWORD);
    if (!(emailOk && passwordOk)) {
      throw new AppError("INVALID_CREDENTIALS", "Invalid email or password", 401);
    }

    const token = await signToken({
      userId: email,
      tenantId: config.AUTH_TENANT_ID,
      role: "ADMIN",
    });
    res.status(200).json({ success: true, data: { token, expiresIn: 3600 } });
  }),
);

export default router;