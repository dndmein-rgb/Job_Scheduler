import fs from "node:fs";
import path from "node:path";
import { asyncHandler, NotFoundError } from "@job-platform/shared-utils";
import { prisma } from "../../infrastructure/prisma.js";
import { authOf } from "../../middlewares/auth.middleware.js";
import { config } from "../../config/index.js";
import { jobService } from "./job.container.js";

/** Shape of the JSON we stored in outbox.payload. */
type OutboxEnvelope = {
  occurredAt: string;
  payload?: Record<string, unknown>;
};

/** GET /jobs/:id/events: ordered history of one job. */
export const getJobEvents = asyncHandler(async (req, res) => {
  const id = req.params.id as string;
  // Throws 404 if the caller cannot see this job, so events are never leaked.
  await jobService.getById(id, authOf(req));

  const rows = await prisma.outbox.findMany({
    where: { payload: { path: ["jobId"], equals: id } },
    orderBy: { createdAt: "asc" },
  });

  res.status(200).json({
    success: true,
    data: rows.map((row) => {
      const envelope = row.payload as unknown as OutboxEnvelope;
      return {
        eventId: row.eventId,
        eventType: row.eventType,
        occurredAt: envelope.occurredAt,
        recordedAt: row.createdAt,
        published: row.publishedAt !== null,
        details: envelope.payload ?? {},
      };
    }),
  });
});

function reportFileName(result: unknown): string | null {
  if (typeof result !== "object" || result === null) return null;
  const file = (result as { file?: unknown }).file;
  // basename blocks path traversal even if the stored value were tampered with.
  return typeof file === "string" ? path.basename(file) : null;
}

/** GET /jobs/:id/report: streams a GENERATE_REPORT output file. */
export const downloadReport = asyncHandler(async (req, res) => {
  const job = await jobService.getById(req.params.id as string, authOf(req));
  const name = job.type === "GENERATE_REPORT" ? reportFileName(job.result) : null;
  if (!name) throw new NotFoundError("Report", job.id);

  const fullPath = path.resolve(config.REPORT_DIR, name);
  if (!fs.existsSync(fullPath)) throw new NotFoundError("Report file", job.id);

  res.download(fullPath, name);
});