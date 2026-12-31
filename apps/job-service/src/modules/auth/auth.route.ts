import { Router } from "express";
import { asyncHandler, AppError, generateId } from "@job-platform/shared-utils";
import { prisma } from "../../infrastructure/prisma.js";
import { signToken } from "../../middlewares/auth.middleware.js";
import { validateBody } from "../../middlewares/validate.middleware.js";
import { createRateLimiter } from "../../middlewares/rate-limit.middleware.js";
import { DUMMY_HASH, hashPassword, verifyPassword } from "./password.js";
import {
  loginSchema,
  signupSchema,
  type LoginInput,
  type SignupInput,
} from "./auth.schema.js";

const loginLimiter = createRateLimiter({
  windowMs: 15 * 60_000,
  limit: 10,
  prefix: "auth-login",
  error: { code: "LOGIN_RATE_LIMITED", message: "Too many login attempts. Try later." },
});

// Signup is more abusable than login (it creates rows and costs an argon2 hash),
// so it gets its own tighter bucket.
const signupLimiter = createRateLimiter({
  windowMs: 60 * 60_000,
  limit: 5,
  prefix: "auth-signup",
  error: { code: "SIGNUP_RATE_LIMITED", message: "Too many signups from this address. Try later." },
});

// Duck-typed Prisma unique-constraint check (same approach as job.service.ts).
function isUniqueViolation(err: unknown): boolean {
  return typeof err === "object" && err !== null && "code" in err && err.code === "P2002";
}

const router = Router();

router.post(
  "/signup",
  signupLimiter,
  validateBody(signupSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body as SignupInput;

    const passwordHash = await hashPassword(password);

    let user;
    try {
      user = await prisma.user.create({
        data: {
          email: email.toLowerCase(),
          passwordHash,
          role: "USER", // hard-coded: signup can never grant ADMIN
          tenantId: generateId(), // own tenant = own isolated job space
        },
      });
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new AppError("EMAIL_TAKEN", "An account with this email already exists", 409);
      }
      throw err;
    }

    const token = await signToken({
      userId: user.id,
      tenantId: user.tenantId,
      role: user.role,
    });
    res.status(201).json({ success: true, data: { token, expiresIn: 3600 } });
  }),
);

router.post(
  "/login",
  loginLimiter,
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body as LoginInput;

    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });

    // Always run one verification so timing doesn't reveal whether the email exists.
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