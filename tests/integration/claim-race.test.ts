import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";

// The worker's config module validates env at import time, so set defaults
// before any worker module is loaded. Dynamic imports below enforce the order.
process.env.DATABASE_URL ??=
  "postgresql://jobplatform:jobplatform@localhost:5435/jobplatform?schema=public";
process.env.REDIS_URL ??= "redis://:jobplatform@localhost:6381";
process.env.WORKER_ID ??= "claim-test-worker";

type PrismaModule =
  typeof import("../../apps/worker/src/infrastructure/prisma.js");
type LifecycleModule =
  typeof import("../../apps/worker/src/services/job-lifecycle.service.js");

describe("claim race (regression: one QUEUED job run by many workers)", () => {
  let prisma: PrismaModule["prisma"];
  let jobLifecycle: LifecycleModule["jobLifecycle"];
  const jobId = randomUUID();

  beforeAll(async () => {
    ({ prisma } =
      await import("../../apps/worker/src/infrastructure/prisma.js"));
    ({ jobLifecycle } =
      await import("../../apps/worker/src/services/job-lifecycle.service.js"));

    await prisma.job.create({
      data: {
        id: jobId,
        type: "SEND_EMAIL",
        status: "QUEUED",
        payload: {},
        maxAttempts: 3,
        tenantId: "tenant-test",
      },
    });
    console.log("beforeAll: done");
  }, 30_000);

  afterAll(async () => {
    await prisma.$executeRaw`DELETE FROM outbox WHERE payload->>'jobId' = ${jobId}`;
    await prisma.job.deleteMany({ where: { id: jobId } });
    await prisma.$disconnect();
  });

  it("N concurrent claims produce exactly one winner", async () => {
    const attempts = Array.from({ length: 20 }, () =>
      jobLifecycle.claim(jobId),
    );
    const results = await Promise.all(attempts);

    const winners = results.filter((r) => r !== null);
    expect(winners).toHaveLength(1);

    // The database agrees: one increment, one RUNNING row.
    const row = await prisma.job.findUniqueOrThrow({ where: { id: jobId } });
    expect(row.status).toBe("RUNNING");
    expect(row.attempts).toBe(1);
  });
});
