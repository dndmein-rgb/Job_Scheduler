export const UNROUTABLE_RELEASE_DELAY_MS = 5_000;

export type RouteDecision =
  | { action: "process" }
  | { action: "release"; delayMs: number; reason: string }
  | { action: "fail"; reason: string };

/**
 * Decide what a worker does with a claimed job.
 * - No processor anywhere in the codebase: a code/config bug, so fail permanently.
 *   Retrying cannot help, and releasing would loop forever.
 * - Processor exists but this worker lacks the capability: release with a delay,
 *   so another worker can take it without a hot loop.
 */
export function routeClaimedJob(input: {
  type: string;
  hasProcessor: boolean;
  canProcess: boolean;
}): RouteDecision {
  if (!input.hasProcessor) {
    return { action: "fail", reason: `No processor exists for job type ${input.type}` };
  }
  if (!input.canProcess) {
    return {
      action: "release",
      delayMs: UNROUTABLE_RELEASE_DELAY_MS,
      reason: `Worker lacks capability ${input.type}`,
    };
  }
  return { action: "process" };
}