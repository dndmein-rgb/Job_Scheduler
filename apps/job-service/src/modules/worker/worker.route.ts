import { Router } from "express";
import { validateQuery } from "../../middlewares/validate.middleware.js";
import { requireAuth } from "../../middlewares/auth.middleware.js";
import { listWorkersQuerySchema } from "./worker.schema.js";
import { list, getById } from "./worker.controller.js";
import { getWorkerDetail } from "./worker.detail.js";

const router = Router();

router.use(requireAuth);

router.get("/", validateQuery(listWorkersQuerySchema), list);
router.get("/:id", getById);
router.get("/:id/detail", getWorkerDetail);

export default router;