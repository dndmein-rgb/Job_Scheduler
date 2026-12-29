import { Queue } from "bullmq";
import { redis } from "./redis.js";
import { logger } from "../config/logger.js";
import {
  buildQueueJobId,
  DomainPriority,
  mapPriorityToBullmq,
} from "@job-platform/shared-utils";

export const JOB_QUEUE_NAME = "jobs";
export const JOB_PROCESS_NAME = "process";

export type QueueJobData = { jobId: string };

export const jobQueue = new Queue<QueueJobData>(JOB_QUEUE_NAME, {
  connection: redis,
  defaultJobOptions: {
    removeOnComplete: { count: 1000 },
    removeOnFail: { count: 5000 },
    attempts: 1,
  },
});

export type EnqueueOptions = {
  /** DB row version (e.g. updatedAt ms). Same version => same BullMQ job. Omit for a fresh enqueue. */
  stateVersion?: number;
  /** Delay before workers can see the job. */
  delayMs?: number;
};
export async function enqueueJob(
  jobId: string,
  priority?: DomainPriority,
  opts: EnqueueOptions = {},
): Promise<void> {
  const bullPriority = mapPriorityToBullmq(priority);
  await jobQueue.add(
    JOB_PROCESS_NAME,
    { jobId },
    {
      jobId: buildQueueJobId(jobId, opts.stateVersion),
      priority: bullPriority,
    },
  );
  logger.info("Scheduler enqueued job to BullMQ", {
    jobId,
    priority: priority ?? "MEDIUM",
    bullPriority,
  });
}
