import { prisma } from "../infrastructure/prisma.js";
import type { ProcessorContext } from "./types.js";

type CleanupPayload = { olderThanDays?: number };

const DAY_MS = 86_400_000;

/**
 * Deletes COMPLETED jobs older than N days, scoped to the job's own tenant.
 * Admin-only at creation time, and it never touches other tenants.
 */
export async function cleanupProcessor(
  ctx: ProcessorContext,
): Promise<Record<string, unknown>> {
  const payload = (ctx.payload ?? {}) as CleanupPayload;
  const raw = Number(payload.olderThanDays ?? 30);
  const days = Number.isFinite(raw) ? Math.min(365, Math.max(1, Math.floor(raw))) : 30;

  const cutoff = new Date(Date.now() - days * DAY_MS);
  const result = await prisma.job.deleteMany({
    where: {
      tenantId: ctx.tenantId,
      status: "COMPLETED",
      completedAt: { lt: cutoff },
    },
  });

  return { deleted: result.count, olderThanDays: days };
}