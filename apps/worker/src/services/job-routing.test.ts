import { describe, it, expect } from "vitest";
import { routeClaimedJob, UNROUTABLE_RELEASE_DELAY_MS } from "./job-routing.js";

describe("routeClaimedJob (regression: unsupported-type hot loop)", () => {
  it("fails permanently when no processor exists, never releases", () => {
    const d = routeClaimedJob({ type: "CLEANUP", hasProcessor: false, canProcess: false });
    expect(d.action).toBe("fail");
  });

  it("delays re-release when the processor exists but this worker lacks the capability", () => {
    const d = routeClaimedJob({ type: "SEND_EMAIL", hasProcessor: true, canProcess: false });
    if (d.action !== "release") throw new Error(`expected release, got ${d.action}`);
    expect(d.delayMs).toBe(UNROUTABLE_RELEASE_DELAY_MS);
    expect(d.delayMs).toBeGreaterThan(0);
  });

  it("processes when processor and capability both exist", () => {
    const d = routeClaimedJob({ type: "SEND_EMAIL", hasProcessor: true, canProcess: true });
    expect(d.action).toBe("process");
  });
});