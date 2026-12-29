import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Queue, Worker } from "bullmq";
import IORedis from "ioredis";
import { randomUUID } from "node:crypto";
import { buildQueueJobId } from "@job-platform/shared-utils";

const REDIS_URL = process.env.REDIS_URL ?? "redis://:jobplatform@localhost:6381";

async function waitFor(cond: () => boolean, timeoutMs = 5000): Promise<void> {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > timeoutMs) throw new Error("waitFor timed out");
    await new Promise((r) => setTimeout(r, 50));
  }
}

describe("BullMQ enqueue ids (regression: retries silently dropped)", () => {
  const queueName = `it-${randomUUID()}`;
  let connection: IORedis;
  let queue: Queue<{ jobId: string }>;

  beforeAll(() => {
    connection = new IORedis(REDIS_URL, { maxRetriesPerRequest: null });
    queue = new Queue(queueName, { connection });
  });

  afterAll(async () => {
    await queue.obliterate({ force: true });
    await queue.close();
    await connection.quit();
  });

  it("a retry runs even after the first run has completed", async () => {
    const workerConn = new IORedis(REDIS_URL, { maxRetriesPerRequest: null });
    const processed: string[] = [];
    const worker = new Worker<{ jobId: string }>(
      queueName,
      async (job) => {
        processed.push(job.data.jobId);
      },
      { connection: workerConn },
    );
    await worker.waitUntilReady();

    const jobId = randomUUID();
    await queue.add("process", { jobId }, { jobId: buildQueueJobId(jobId) });
    await waitFor(() => processed.length === 1);

    // Retry: same DB job, new enqueue. Before the fix this was dropped.
    await queue.add("process", { jobId }, { jobId: buildQueueJobId(jobId) });
    await waitFor(() => processed.length === 2);

    await worker.close();
    await workerConn.quit();
  });

  it("the same state version collapses to one BullMQ job (reconciler re-enqueue is idempotent)", async () => {
    const jobId = randomUUID();
    const id = buildQueueJobId(jobId, 1_700_000_000_000);

    await queue.add("process", { jobId }, { jobId: id });
    await queue.add("process", { jobId }, { jobId: id });

    const waiting = await queue.getJobs(["waiting"]);
    expect(waiting.filter((j) => j.id === id)).toHaveLength(1);
  });
});