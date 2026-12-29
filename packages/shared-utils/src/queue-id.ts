import { randomUUID } from "node:crypto";

/**
 * BullMQ dedupes on jobId while the job record exists in Redis.
 * - No version: a fresh id per enqueue, so a retry is never dropped.
 * - With version (e.g. updatedAt ms): the same DB state always maps to the
 *   same BullMQ id, so repeated re-enqueues of one state collapse into one job.
 * Colons are avoided because BullMQ rejects custom ids containing ':'.
 */
export function buildQueueJobId(jobId: string, version?: number): string {
  return `${jobId}__${version ?? randomUUID()}`;
}