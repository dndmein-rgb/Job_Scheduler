import { NotFoundError } from "@job-platform/shared-utils";
import { prisma, type Prisma } from "../../infrastructure/prisma.js";
import type { AuthContext } from "../../middlewares/auth.middleware.js";
import type { ScheduleCreateInput } from "./admin.ops.schema.js";

export class ScheduleService {
  list() {
    return prisma.recurringJob.findMany({ orderBy: { createdAt: "desc" } });
  }

  create(input: ScheduleCreateInput, auth: AuthContext) {
    return prisma.recurringJob.create({
      data: {
        name: input.name,
        type: input.type,
        payload: input.payload as Prisma.InputJsonValue,
        intervalMinutes: input.intervalMinutes,
        // First run one interval from now, so a daily CLEANUP doesn't fire right away.
        nextRunAt: new Date(Date.now() + input.intervalMinutes * 60_000),
        tenantId: auth.tenantId,
      },
    });
  }

  async setEnabled(id: string, enabled: boolean) {
    const { count } = await prisma.recurringJob.updateMany({ where: { id }, data: { enabled } });
    if (count === 0) throw new NotFoundError("Schedule", id);
    return prisma.recurringJob.findUniqueOrThrow({ where: { id } });
  }

  async remove(id: string): Promise<void> {
    const { count } = await prisma.recurringJob.deleteMany({ where: { id } });
    if (count === 0) throw new NotFoundError("Schedule", id);
  }
}

export const scheduleService = new ScheduleService();