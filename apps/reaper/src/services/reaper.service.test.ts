import { describe, it, expect, vi, beforeEach } from "vitest";

const { findMany, enqueueJobMock } = vi.hoisted(() => ({
  findMany: vi.fn(),
  enqueueJobMock: vi.fn(async () => undefined),
}));

vi.mock("../config/index.js", () => ({
  config: {
    LEASE_GRACE_MS: 2000,
    WORKER_STALE_MS: 30_000,
    STRANDED_QUEUED_AGE_MS: 60_000,
  },
}));
vi.mock("../config/logger.js", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));
vi.mock("../infrastructure/prisma.js", () => ({
  prisma: { job: { findMany } },
}));
vi.mock("../infrastructure/bullmq.js", () => ({
  enqueueJob: enqueueJobMock,
}));

import { ReaperService } from "./reaper.service.js";

describe("reenqueueStrandedQueued (regression: QUEUED rows never re-enqueued)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("re-enqueues stale QUEUED rows keyed by their state version", async () => {
    const updatedAt = new Date("2026-01-01T00:00:00Z");
    findMany.mockResolvedValue([{ id: "job-1", priority: "HIGH", updatedAt }]);

    const count = await new ReaperService().reenqueueStrandedQueued();

    expect(count).toBe(1);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ status: "QUEUED" }),
      }),
    );
    expect(enqueueJobMock).toHaveBeenCalledWith("job-1", "HIGH", {
      stateVersion: updatedAt.getTime(),
    });
  });

  it("keeps sweeping when one enqueue fails", async () => {
    const updatedAt = new Date("2026-01-01T00:00:00Z");
    findMany.mockResolvedValue([
      { id: "job-1", priority: "LOW", updatedAt },
      { id: "job-2", priority: "LOW", updatedAt },
    ]);
    enqueueJobMock
      .mockRejectedValueOnce(new Error("redis down"))
      .mockResolvedValueOnce(undefined);

    const count = await new ReaperService().reenqueueStrandedQueued();

    expect(count).toBe(1);
    expect(enqueueJobMock).toHaveBeenCalledTimes(2);
  });
});