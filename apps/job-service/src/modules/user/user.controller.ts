import type { Request, Response } from "express";
import { asyncHandler } from "@job-platform/shared-utils";
import { authOf } from "../../middlewares/auth.middleware.js";
import { userService } from "./user.service.js";
import type { ListUsersQuery, UpdateRoleBody } from "./user.schema.js";

export const listUsers = asyncHandler(async (req: Request, res: Response) => {
  const query = (req as Request & { validatedQuery: ListUsersQuery }).validatedQuery;
  const result = await userService.list(query.page, query.limit);

  res.status(200).json({
    success: true,
    data: result.items,
    meta: {
      total: result.total,
      page: result.page,
      limit: result.limit,
      totalPages: result.totalPages,
    },
  });
});

export const updateUserRole = asyncHandler(async (req: Request, res: Response) => {
  const body = req.body as UpdateRoleBody;
  const user = await userService.updateRole(
    req.params.id as string,
    body.role,
    authOf(req).userId,
  );
  res.status(200).json({ success: true, data: user });
});