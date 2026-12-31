import { prisma } from "../../infrastructure/prisma.js";
import { jobQueue } from "../../infrastructure/bullmq.js";
import { adminService } from "./admin.container.js";
import type { QueueState } from "./admin.ops.schema.js";

type BullState = "waiting" | "prioritized" | "active" | "delayed" | "failed" | "completed";

// BullMQ moves prioritized jobs out of "waiting", so "waiting" must query both sets.
const BULL_STATES: Record<QueueState, BullState[]> = {
  waiting: ["waiting", "prioritized"],
  active: ["active"],
  delayed: ["delayed"],
  failed: ["failed"],
  completed: ["completed"],
};

export class AdminOpsService {
  /** Jobs currently sitting in one BullMQ state, enriched with their DB row. */
  async listQueueJobs(state: QueueState, limit: number) {
    const bullJobs = await jobQueue.getJobs(BULL_STATES[state], 0, limit - 1, false);
    const jobIds = bullJobs.map((j) => j.data.jobId);

    const rows = await prisma.job.findMany({
      where: { id: { in: jobIds } },
      select: {
        id: true,
        type: true,
        status: true,
        priority: true,
        attempts: true,
        maxAttempts: true,
        progress: true,
        tenantId: true,
      },
    });
    const byId = new Map(rows.map((r) => [r.id, r]));

    return bullJobs.map((j) => ({
      bullId: String(j.id),
      name: j.name,
      jobId: j.data.jobId,
      timestamp: j.timestamp,
      processedOn: j.processedOn ?? null,
      failedReason: j.failedReason || null,
      delay: j.delay,
      job: byId.get(j.data.jobId) ?? null,
    }));
  }

  /** One payload for the live stream: same data the dashboard polls for. */
  async liveSnapshot() {
    const [stats, queues, outbox] = await Promise.all([
      adminService.getStats(),
      adminService.getQueueStats(),
      adminService.getOutboxStats(),
    ]);
    return { stats, queues, outbox };
  }

  /**
   * Per-tenant totals and failure rate.
   * failureRate = DEAD / (COMPLETED + DEAD). FAILED is transient (it may retry), so it is excluded.
   */
  async tenantStats() {
    const groups = await prisma.job.groupBy({
      by: ["tenantId", "status"],
      _count: { _all: true },
    });

    const byTenant = new Map<string, Record<string, number>>();
    for (const g of groups) {
      const bucket = byTenant.get(g.tenantId) ?? {};
      bucket[g.status] = g._count._all;
      byTenant.set(g.tenantId, bucket);
    }

    return [...byTenant.entries()]
      .map(([tenantId, byStatus]) => {
        const total = Object.values(byStatus).reduce((a, b) => a + b, 0);
        const completed = byStatus.COMPLETED ?? 0;
        const dead = byStatus.DEAD ?? 0;
        const finished = completed + dead;
        return {
          tenantId,
          total,
          byStatus,
          completed,
          dead,
          failureRate: finished === 0 ? 0 : dead / finished,
        };
      })
      .sort((a, b) => b.total - a.total);
  }
}

export const adminOpsService = new AdminOpsService();