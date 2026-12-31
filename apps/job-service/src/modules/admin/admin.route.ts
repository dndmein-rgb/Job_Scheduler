import { Router } from "express";
import {
  validateBody,
  validateQuery,
} from "../../middlewares/validate.middleware.js";
import {
  cancelDeadBodySchema,
  listDeadJobsQuerySchema,
} from "./admin.schema.js";
import {
  cancelDeadJob,
  getOutboxStats,
  getQueueStats,
  getStats,
  listDeadJobs,
  retryDeadJob,
} from "./admin.controller.js";
import { listUsers, updateUserRole } from "../user/user.controller.js";
import {
  listUsersQuerySchema,
  updateRoleBodySchema,
} from "../user/user.schema.js";
import {
  requireAuth,
  requireAdmin,
} from "../../middlewares/auth.middleware.js";

const router = Router();

router.use(requireAuth, requireAdmin);

/** List DEAD jobs (DLQ view) */
router.get("/dead-jobs", validateQuery(listDeadJobsQuerySchema), listDeadJobs);

/** Retry a DEAD job → QUEUED + enqueue */
router.post("/dead-jobs/:id/retry", retryDeadJob);

/** Permanently cancel a DEAD job → CANCELLED */
router.post(
  "/dead-jobs/:id/cancel",
  validateBody(cancelDeadBodySchema),
  cancelDeadJob,
);

/** Aggregate job counts by status */
router.get("/stats", getStats);

/** Queue and outbox health */
router.get("/queues", getQueueStats);
router.get("/outbox-stats", getOutboxStats);

/** User management */
router.get("/users", validateQuery(listUsersQuerySchema), listUsers);
router.patch("/users/:id/role", validateBody(updateRoleBodySchema), updateUserRole);

export default router;