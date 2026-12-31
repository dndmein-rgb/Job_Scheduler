import { asyncHandler, NotFoundError } from "@job-platform/shared-utils";
import { prisma } from "../../infrastructure/prisma.js";

/**
 * GET /workers/:id/detail
 * - activeJobs: jobs this worker is running now (its lease is on them)
 * - completedCount / failedCount: counted from outbox events, because completing a job
 *   clears leaseOwner, so the jobs table cannot answer "how many did it finish?"
 */
export const getWorkerDetail = asyncHandler(async (req, res) => {
  const id = req.params.id as string;
  const worker = await prisma.worker.findUnique({ where: { id } });
  if (!worker) throw new NotFoundError("Worker", id);

  // Worker events store the worker id under payload.workerId (inside the envelope's payload).
  const workerPath = ["payload", "workerId"];

  const [activeJobs, completedCount, failedCount] = await Promise.all([
    prisma.job.findMany({
      where: { status: "RUNNING", leaseOwner: id },
      select: {
        id: true,
        type: true,
        attempts: true,
        progress: true,
        startedAt: true,
        tenantId: true,
      },
      orderBy: { startedAt: "desc" },
    }),
    prisma.outbox.count({
      where: { eventType: "job.completed", payload: { path: workerPath, equals: id } },
    }),
    prisma.outbox.count({
      where: { eventType: "job.failed", payload: { path: workerPath, equals: id } },
    }),
  ]);

  res.status(200).json({
    success: true,
    data: { worker, activeJobs, completedCount, failedCount },
  });
});