import { generateId } from "@job-platform/shared-utils";
import { JOB_EVENT_TYPES } from "@job-platform/shared-events";
import { TOPICS } from "@job-platform/shared-kafka";
import { prisma, type Prisma } from "../infrastructure/prisma.js";
import { enqueueJob } from "../infrastructure/bullmq.js";
import { logger } from "../config/logger.js";

/**
 * Fires due recurring schedules. Each firing creates a normal job row + CREATED
 * outbox event, so scheduled jobs look identical to user-created ones.
 *
 * Concurrency: the schedule row is claimed with an optimistic check on nextRunAt,
 * so two scheduler instances can't both fire the same tick.
 */
export class RecurringService {
  async tick(): Promise<number> {
    const now = new Date();

    const due = await prisma.recurringJob.findMany({
      where: { enabled: true, nextRunAt: { lte: now } },
      take: 20,
      orderBy: { nextRunAt: "asc" },
    });

    let fired = 0;

    for (const schedule of due) {
      try {
        const jobId = generateId();
        const eventId = generateId();
        const nextRunAt = new Date(now.getTime() + schedule.intervalMinutes * 60_000);

        const claimed = await prisma.$transaction(async (tx) => {
          const advanced = await tx.recurringJob.updateMany({
            where: { id: schedule.id, nextRunAt: schedule.nextRunAt },
            data: { nextRunAt },
          });
          if (advanced.count === 0) return false;

          await tx.job.create({
            data: {
              id: jobId,
              type: schedule.type,
              status: "QUEUED",
              priority: "MEDIUM",
              payload: schedule.payload as Prisma.InputJsonValue,
              maxAttempts: 3,
              attempts: 0,
              cancelRequested: false,
              tenantId: schedule.tenantId,
            },
          });

          await tx.outbox.create({
            data: {
              id: generateId(),
              eventId,
              eventType: JOB_EVENT_TYPES.CREATED,
              topic: TOPICS.JOB_EVENTS,
              payload: {
                eventId,
                eventType: JOB_EVENT_TYPES.CREATED,
                occurredAt: now.toISOString(),
                jobId,
                jobType: schedule.type,
                tenantId: schedule.tenantId,
                payload: {
                  status: "QUEUED",
                  priority: "MEDIUM",
                  scheduleId: schedule.id,
                },
              },
            },
          });

          return true;
        });

        if (!claimed) continue;

        try {
          await enqueueJob(jobId, "MEDIUM");
        } catch (err) {
          // Same recovery as the other services: the row is QUEUED, so the reaper's sweep picks it up.
          logger.error("Recurring: job created but enqueue failed", { jobId, err });
        }

        fired += 1;
        logger.info("Recurring job fired", { scheduleId: schedule.id, jobId, type: schedule.type });
      } catch (err) {
        logger.error("Recurring: failed to fire schedule", { scheduleId: schedule.id, err });
      }
    }

    return fired;
  }
}

export const recurringService = new RecurringService();