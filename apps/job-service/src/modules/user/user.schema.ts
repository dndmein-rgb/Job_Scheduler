import { z } from "zod";

export const updateRoleBodySchema = z
  .object({
    role: z.enum(["ADMIN", "USER"]),
  })
  .strict();

export const listUsersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type UpdateRoleBody = z.infer<typeof updateRoleBodySchema>;
export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;