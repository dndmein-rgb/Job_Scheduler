import type { Request, Response } from "express";
import { asyncHandler, ValidationError } from "@job-platform/shared-utils";
import { authOf } from "../../middlewares/auth.middleware.js";
import { logger } from "../../config/logger.js";
import { adminOpsService } from "./admin.ops.service.js";
import { scheduleService } from "./admin.schedule.service.js";
import {
  queueStateSchema,
  type ScheduleCreateInput,
} from "./admin.ops.schema.js";

export const listQueueJobs = asyncHandler(async (req: Request, res: Response) => {
  const parsed = queueStateSchema.safeParse(req.params.state);
  if (!parsed.success) {
    throw new ValidationError("Unknown queue state", { allowed: queueStateSchema.options });
  }
  const query = (req as Request & { validatedQuery: { limit: number } }).validatedQuery;
  const data = await adminOpsService.listQueueJobs(parsed.data, query.limit);
  res.status(200).json({ success: true, data });
});

export const tenantStats = asyncHandler(async (_req: Request, res: Response) => {
  const data = await adminOpsService.tenantStats();
  res.status(200).json({ success: true, data });
});

/**
 * Server-Sent Events: pushes a snapshot every 2 seconds.
 * Uses fetch on the client (not EventSource) so the Authorization header can be sent.
 * Auth is checked once at connect time by requireAuth on the router.
 */
export function liveStream(req: Request, res: Response): void {
  res.status(200);
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  let closed = false;

  const push = async () => {
    if (closed) return;
    try {
      const snapshot = await adminOpsService.liveSnapshot();
      if (!closed) {
        res.write(`event: snapshot\ndata: ${JSON.stringify(snapshot)}\n\n`);
      }
    } catch (err) {
      logger.warn("Live snapshot failed", { err });
    }
  };

  void push();
  const timer = setInterval(() => void push(), 2000);

  req.on("close", () => {
    closed = true;
    clearInterval(timer);
  });
}

export const listSchedules = asyncHandler(async (_req: Request, res: Response) => {
  const data = await scheduleService.list();
  res.status(200).json({ success: true, data });
});

export const createSchedule = asyncHandler(async (req: Request, res: Response) => {
  const data = await scheduleService.create(req.body as ScheduleCreateInput, authOf(req));
  res.status(201).json({ success: true, data });
});

export const updateSchedule = asyncHandler(async (req: Request, res: Response) => {
  const body = req.body as { enabled: boolean };
  const data = await scheduleService.setEnabled(req.params.id as string, body.enabled);
  res.status(200).json({ success: true, data });
});

export const deleteSchedule = asyncHandler(async (req: Request, res: Response) => {
  await scheduleService.remove(req.params.id as string);
  res.status(200).json({ success: true, data: { deleted: true } });
});