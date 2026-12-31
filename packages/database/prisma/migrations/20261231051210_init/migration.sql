-- AlterTable
ALTER TABLE "jobs" ADD COLUMN     "progress" INTEGER;

-- CreateTable
CREATE TABLE "recurring_jobs" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "intervalMinutes" INTEGER NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "nextRunAt" TIMESTAMP(3) NOT NULL,
    "tenantId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "recurring_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "recurring_jobs_enabled_nextRunAt_idx" ON "recurring_jobs"("enabled", "nextRunAt");
