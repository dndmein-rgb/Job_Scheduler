import { describe, it, expect } from "vitest";
import { createJobBodySchema } from "./job.schema.js";

describe("createJobBodySchema (regression: unsupported job types accepted)", () => {
  it("rejects a type with no processor", () => {
    const result = createJobBodySchema.safeParse({
      type: "UNKNOWN_TYPE",
      payload: {},
    });
    expect(result.success).toBe(false);
  });

  it("accepts a supported type", () => {
    const result = createJobBodySchema.safeParse({
      type: "SEND_EMAIL",
      payload: {},
    });
    expect(result.success).toBe(true);
  });
});
