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
  createSchedule,
  deleteSchedule,
  listQueueJobs,
  liveStream,
  listSchedules,
  tenantStats,
  updateSchedule,
} from "./admin.ops.controller.js";
import {
  queueJobsQuerySchema,
  schedulePatchSchema,
  scheduleCreateSchema,
} from "./admin.ops.schema.js";
import {
  requireAuth,
  requireAdmin,
} from "../../middlewares/auth.middleware.js";

const router = Router();

router.use(requireAuth, requireAdmin);

/** Dead letter queue */
router.get("/dead-jobs", validateQuery(listDeadJobsQuerySchema), listDeadJobs);
router.post("/dead-jobs/:id/retry", retryDeadJob);
router.post(
  "/dead-jobs/:id/cancel",
  validateBody(cancelDeadBodySchema),
  cancelDeadJob,
);

/** Counts */
router.get("/stats", getStats);
router.get("/queues", getQueueStats);
router.get("/outbox-stats", getOutboxStats);

/** Queue contents: what is in waiting, active, delayed, failed, completed right now */
router.get(
  "/queues/:state/jobs",
  validateQuery(queueJobsQuerySchema),
  listQueueJobs,
);

/** Live push (SSE) */
router.get("/stream", liveStream);

/** Per-tenant dashboard */
router.get("/tenants", tenantStats);

/** Recurring schedules */
router.get("/schedules", listSchedules);
router.post("/schedules", validateBody(scheduleCreateSchema), createSchedule);
router.patch("/schedules/:id", validateBody(schedulePatchSchema), updateSchedule);
router.delete("/schedules/:id", deleteSchedule);

/** User management */
router.get("/users", validateQuery(listUsersQuerySchema), listUsers);
router.patch("/users/:id/role", validateBody(updateRoleBodySchema), updateUserRole);

export default router;