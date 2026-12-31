import { z } from "zod";
import { SUPPORTED_JOB_TYPES } from "@job-platform/shared-types";

export const QUEUE_STATES = ["waiting", "active", "delayed", "failed", "completed"] as const;
export type QueueState = (typeof QUEUE_STATES)[number];
export const queueStateSchema = z.enum(QUEUE_STATES);

export const queueJobsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const scheduleCreateSchema = z
  .object({
    name: z.string().min(1).max(100),
    type: z.enum(SUPPORTED_JOB_TYPES),
    payload: z.record(z.unknown()).default({}),
    // Minimum 1 minute, maximum 31 days.
    intervalMinutes: z.number().int().min(1).max(60 * 24 * 31),
  })
  .strict();

export const schedulePatchSchema = z.object({ enabled: z.boolean() }).strict();

export type ScheduleCreateInput = z.infer<typeof scheduleCreateSchema>;