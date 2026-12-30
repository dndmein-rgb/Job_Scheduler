import { Router } from "express";
import { z } from "zod";
import { asyncHandler, AppError } from "@job-platform/shared-utils";
import { prisma } from "../../infrastructure/prisma.js";
import { signToken } from "../../middlewares/auth.middleware.js";
import { validateBody } from "../../middlewares/validate.middleware.js";
import { createRateLimiter } from "../../middlewares/rate-limit.middleware.js";
import { DUMMY_HASH, verifyPassword } from "./password.js";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(256),
});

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

    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });

    // Always run one verification, so timing doesn't reveal whether the email exists.
    const passwordOk = await verifyPassword(user?.passwordHash ?? DUMMY_HASH, password);

    if (!user || !passwordOk) {
      throw new AppError("INVALID_CREDENTIALS", "Invalid email or password", 401);
    }

    const token = await signToken({
      userId: user.id,
      tenantId: user.tenantId,
      role: user.role,
    });
    res.status(200).json({ success: true, data: { token, expiresIn: 3600 } });
  }),
);

export default router;