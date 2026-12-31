import { AppError, NotFoundError } from "@job-platform/shared-utils";
import { prisma } from "../../infrastructure/prisma.js";
import { logger } from "../../config/logger.js";

/** Never return passwordHash or token data from admin endpoints. */
const publicUserSelect = {
  id: true,
  email: true,
  role: true,
  tenantId: true,
  emailVerifiedAt: true,
  createdAt: true,
} as const;

export class UserService {
  async list(page: number, limit: number) {
    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      prisma.user.findMany({
        select: publicUserSelect,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.user.count(),
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  async updateRole(targetId: string, role: "ADMIN" | "USER", actorId: string) {
    if (targetId === actorId && role !== "ADMIN") {
      throw new AppError(
        "CANNOT_DEMOTE_SELF",
        "You cannot remove your own admin role",
        409,
      );
    }

    const existing = await prisma.user.findUnique({ where: { id: targetId } });
    if (!existing) throw new NotFoundError("User", targetId);

    // One transaction: the role change and the forced logout succeed or fail together.
    const [updated] = await prisma.$transaction([
      prisma.user.update({
        where: { id: targetId },
        data: { role },
        select: publicUserSelect,
      }),
      // Revoking refresh tokens forces re-login, so the new role is picked up
      // once the current access token expires (max 15 minutes).
      prisma.refreshToken.updateMany({
        where: { userId: targetId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    logger.info("User role changed", {
      targetId,
      from: existing.role,
      to: role,
      actorId,
    });
    return updated;
  }
}

export const userService = new UserService();