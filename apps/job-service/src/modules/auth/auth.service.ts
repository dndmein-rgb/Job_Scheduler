import { AppError, generateId, NotFoundError } from "@job-platform/shared-utils";
import { prisma } from "../../infrastructure/prisma.js";
import { mailer } from "../../infrastructure/mailer.js";
import { signToken } from "../../middlewares/auth.middleware.js";
import { config } from "../../config/index.js";
import { logger } from "../../config/logger.js";
import { DUMMY_HASH, hashPassword, verifyPassword } from "./password.js";
import { hashToken, randomToken } from "./auth.tokens.js";
import { REFRESH_TTL_MS } from "./auth.cookies.js";
import type {
  LoginInput,
  ResendVerificationInput,
  SignupInput,
  VerifyEmailInput,
} from "./auth.schema.js";

export const ACCESS_TOKEN_TTL_SEC = 15 * 60;
const VERIFY_TTL_MS = 24 * 60 * 60 * 1000;

export type SessionTokens = {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
};

export type Me = {
  id: string;
  email: string;
  role: "ADMIN" | "USER";
  tenantId: string;
  emailVerified: boolean;
};

type RoleUser = { id: string; tenantId: string; role: "ADMIN" | "USER" };

function isUniqueViolation(err: unknown): boolean {
  return typeof err === "object" && err !== null && "code" in err && err.code === "P2002";
}

async function createRefreshToken(userId: string, familyId: string): Promise<string> {
  const raw = randomToken();
  await prisma.refreshToken.create({
    data: {
      userId,
      familyId,
      tokenHash: hashToken(raw),
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
    },
  });
  return raw;
}

/** Issues an access token and a refresh token that starts a new family unless one is given. */
async function issueSession(user: RoleUser, familyId?: string): Promise<SessionTokens> {
  const accessToken = await signToken({
    userId: user.id,
    tenantId: user.tenantId,
    role: user.role,
  });
  const refreshToken = await createRefreshToken(user.id, familyId ?? generateId());
  return { accessToken, refreshToken, expiresIn: ACCESS_TOKEN_TTL_SEC };
}

class AuthService {
  async signup(input: SignupInput): Promise<void> {
    const passwordHash = await hashPassword(input.password);

    let user;
    try {
      user = await prisma.user.create({
        data: {
          email: input.email.toLowerCase(),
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

    await this.sendVerification(user.id, user.email);
  }

  async verifyEmail(input: VerifyEmailInput): Promise<void> {
    const row = await prisma.emailVerificationToken.findUnique({
      where: { tokenHash: hashToken(input.token) },
    });
    if (!row || row.usedAt || row.expiresAt < new Date()) {
      throw new AppError("INVALID_VERIFICATION_TOKEN", "Verification link is invalid or expired", 400);
    }

    await prisma.$transaction(async (tx) => {
      // Claim the token atomically so two clicks can't both succeed.
      const claimed = await tx.emailVerificationToken.updateMany({
        where: { id: row.id, usedAt: null },
        data: { usedAt: new Date() },
      });
      if (claimed.count === 0) {
        throw new AppError("INVALID_VERIFICATION_TOKEN", "Verification link is invalid or expired", 400);
      }
      await tx.user.update({
        where: { id: row.userId },
        data: { emailVerifiedAt: new Date() },
      });
    });
  }

  async resendVerification(input: ResendVerificationInput): Promise<void> {
    const user = await prisma.user.findUnique({
      where: { email: input.email.toLowerCase() },
    });
    // Silent when the account is missing or already verified, so this can't be used to enumerate emails.
    if (user && !user.emailVerifiedAt) {
      await this.sendVerification(user.id, user.email);
    }
  }

  async login(input: LoginInput): Promise<SessionTokens> {
    const user = await prisma.user.findUnique({
      where: { email: input.email.toLowerCase() },
    });

    // Always run one verification so timing doesn't reveal whether the email exists.
    const passwordOk = await verifyPassword(user?.passwordHash ?? DUMMY_HASH, input.password);
    if (!user || !passwordOk) {
      throw new AppError("INVALID_CREDENTIALS", "Invalid email or password", 401);
    }
    // Checked only after the password is correct, so this reveals nothing to strangers.
    if (!user.emailVerifiedAt) {
      throw new AppError("EMAIL_NOT_VERIFIED", "Please verify your email before signing in", 403);
    }

    return issueSession(user);
  }

  /** Rotates the refresh token. A reused token revokes the whole family. */
  async refresh(rawToken: string): Promise<SessionTokens> {
    const unauthorized = () =>
      new AppError("UNAUTHORIZED", "Session expired. Please sign in again.", 401);

    const row = await prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(rawToken) },
      include: { user: true },
    });
    if (!row) throw unauthorized();

    if (row.revokedAt) {
      // A token that was already rotated came back. Assume theft and revoke every token in this family.
      await prisma.refreshToken.updateMany({
        where: { familyId: row.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      logger.warn("Refresh token reuse detected, family revoked", {
        userId: row.userId,
        familyId: row.familyId,
      });
      throw unauthorized();
    }

    if (row.expiresAt < new Date()) throw unauthorized();

    // Claim the old token atomically so two parallel refreshes can't both succeed.
    const rotated = await prisma.refreshToken.updateMany({
      where: { id: row.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (rotated.count === 0) throw unauthorized();

    return issueSession(row.user, row.familyId);
  }

  async logout(rawToken: string | null): Promise<void> {
    if (!rawToken) return;
    const row = await prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(rawToken) },
    });
    if (!row) return;
    await prisma.refreshToken.updateMany({
      where: { familyId: row.familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async me(userId: string): Promise<Me> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, role: true, tenantId: true, emailVerifiedAt: true },
    });
    if (!user) throw new AppError("UNAUTHORIZED", "Account no longer exists", 401);

    return {
      id: user.id,
      email: user.email,
      role: user.role,
      tenantId: user.tenantId,
      emailVerified: user.emailVerifiedAt !== null,
    };
  }

  private async sendVerification(userId: string, email: string): Promise<void> {
    const raw = randomToken();
    await prisma.emailVerificationToken.create({
      data: {
        userId,
        tokenHash: hashToken(raw),
        expiresAt: new Date(Date.now() + VERIFY_TTL_MS),
      },
    });

    const url = `${config.APP_URL}/verify-email?token=${raw}`;
    try {
      await mailer.send({
        to: email,
        subject: "Verify your email",
        text: `Welcome! Verify your email by opening this link within 24 hours:\n\n${url}`,
      });
    } catch (err) {
      // The account exists, so don't fail signup. The user can request another link.
      logger.error("Failed to send verification email", { userId, err });
    }
  }
}

export const authService = new AuthService();