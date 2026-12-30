-- Backfill rows created before tenants existed. Must run before SET NOT NULL,
-- or the NOT NULL step fails on the existing NULL row.
UPDATE "jobs" SET "tenantId" = 'default' WHERE "tenantId" IS NULL;

-- AlterTable
ALTER TABLE "jobs" ALTER COLUMN "tenantId" SET NOT NULL;

-- DropIndex
DROP INDEX "jobs_idempotencyKey_key";

-- DropIndex (the composite unique index below covers tenant lookups)
DROP INDEX "jobs_tenantId_idx";

-- CreateIndex
CREATE UNIQUE INDEX "jobs_tenantId_idempotencyKey_key" ON "jobs"("tenantId", "idempotencyKey");