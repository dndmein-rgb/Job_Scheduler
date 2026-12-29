import { describe, it, expect, vi, beforeEach } from "vitest";

const { findMany, enqueueJobMock, tx, transactionMock } = vi.hoisted(() => {
  const tx = {
    job: { updateMany: vi.fn(async () => ({ count: 1 })) },
    outbox: { create: vi.fn(async () => ({})) },
  };
  return {
    findMany: vi.fn(),
    enqueueJobMock: vi.fn(async () => undefined),
    tx,
    transactionMock: vi.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
  };
});

vi.mock("../infrastructure/prisma.js", () => ({
  prisma: { job: { findMany }, $transaction: transactionMock },
}));
vi.mock("../infrastructure/bullmq.js", () => ({ enqueueJob: enqueueJobMock }));
vi.mock("../config/logger.js", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import { SchedulerService } from "./scheduler.service.js";

describe("SchedulerService.tick (regression: priority dropped on promotion)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("passes the job's priority when re-enqueuing a promoted job", async () => {
    findMany.mockResolvedValue([
      {
        id: "job-1",
        type: "SEND_EMAIL",
        priority: "HIGH",
        tenantId: null,
        scheduledAt: new Date("2026-01-01T00:00:00Z"),
      },
    ]);

    const promoted = await new SchedulerService().tick();

    expect(promoted).toBe(1);
    expect(enqueueJobMock).toHaveBeenCalledWith("job-1", "HIGH");
  });
});