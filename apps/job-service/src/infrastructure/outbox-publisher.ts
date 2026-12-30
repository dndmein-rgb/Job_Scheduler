import { prisma } from "./prisma.js";
import { kafkaProducer } from "./kafka.js";
import { logger } from "../config/logger.js";

/**
 * Drains outbox → Kafka.
 * At-least-once: crash after produce but before mark published may re-send.
 * Consumers should key off eventId.
 */

type OutboxRow = {
  id: string;
  eventId: string;
  eventType: string;
  topic: string;
  payload: unknown;
};
export class OutboxPublisher {
  private running = false;
  private timer: ReturnType<typeof setInterval> | null = null;
  private tickInFlight = false;

  start(pollIntervalMs = 1000): void {
    if (this.running) return;
    this.running = true;
    logger.info("OutboxPublisher started", { pollIntervalMs });
    this.timer = setInterval(() => {
      void this.tick();
    }, pollIntervalMs);
  }

  stop(): void {
    this.running = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    logger.info("OutboxPublisher stopped");
  }

  private async tick(): Promise<void> {
    if (!this.running || this.tickInFlight) return;
    this.tickInFlight = true;
    try {
      await prisma.$transaction(
        async (tx) => {
          // 1. Lock a batch. Rows locked by another replica are skipped.
          const rows = await tx.$queryRaw<OutboxRow[]>`
            SELECT id, "eventId", "eventType", topic, payload
            FROM outbox
            WHERE "publishedAt" IS NULL
            ORDER BY "createdAt" ASC
            LIMIT 50
            FOR UPDATE SKIP LOCKED
          `;

          for (const row of rows) {
            // 2. Send first. If Kafka fails, stop the batch.
            try {
              await kafkaProducer.send({
                topic: row.topic,
                messages: [
                  {
                    key: row.eventId,
                    value: JSON.stringify(row.payload),
                    headers: {
                      eventType: row.eventType,
                      eventId: row.eventId,
                    },
                  },
                ],
              });
            } catch (err) {
              logger.error("Failed to publish outbox row", {
                outboxId: row.id,
                eventType: row.eventType,
                err,
              });
              break;
            }

            // 3. Mark this row as published, one row at a time.
            await tx.outbox.update({
              where: { id: row.id },
              data: { publishedAt: new Date() },
            });
          }
          // 4. Returning normally commits the transaction, so rows sent
          //    before a failure stay marked and the lock is released.
        },
        { timeout: 30_000 },
      );
    } catch (err) {
      logger.error("OutboxPublisher tick failed", { err });
    } finally {
      this.tickInFlight = false;
    }
  }
}

export const outboxPublisher = new OutboxPublisher();
