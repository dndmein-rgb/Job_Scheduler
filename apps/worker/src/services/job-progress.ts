import { prisma } from "../infrastructure/prisma.js";
import { config } from "../config/index.js";

/**
 * Only writes while this worker still owns the job. If the lease was reaped,
 * the update matches zero rows and nothing changes.
 */
export async function writeProgress(jobId: string, percent: number): Promise<void> {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  await prisma.job.updateMany({
    where: { id: jobId, status: "RUNNING", leaseOwner: config.WORKER_ID },
    data: { progress: clamped },
  });
}