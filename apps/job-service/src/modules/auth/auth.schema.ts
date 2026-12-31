import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(256),
});

// .strict(): unknown keys (role, tenantId, ...) are rejected with 400.
export const signupSchema = z
  .object({
    email: z.string().email().max(254),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(256),
  })
  .strict();

export type LoginInput = z.infer<typeof loginSchema>;
export type SignupInput = z.infer<typeof signupSchema>;