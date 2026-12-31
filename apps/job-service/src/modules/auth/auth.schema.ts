import { z } from "zod";

export const loginSchema = z
  .object({
    email: z.string().email().max(254),
    password: z.string().min(1).max(256),
  })
  .strict();

// .strict(): unknown keys such as role or tenantId are rejected with 400.
export const signupSchema = z
  .object({
    email: z.string().email().max(254),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(256),
  })
  .strict();

export const verifyEmailSchema = z
  .object({
    token: z.string().min(20).max(256),
  })
  .strict();

export const resendVerificationSchema = z
  .object({
    email: z.string().email().max(254),
  })
  .strict();

export type LoginInput = z.infer<typeof loginSchema>;
export type SignupInput = z.infer<typeof signupSchema>;
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;
export type ResendVerificationInput = z.infer<typeof resendVerificationSchema>;