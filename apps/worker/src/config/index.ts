import "dotenv/config";
import { z } from "zod";
import os from "node:os";

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  LOG_LEVEL: z.string().default("info"),
  WORKER_ID: z.string().default(`worker-${os.hostname()}`),
  WORKER_CAPABILITIES: z.string().default("SEND_EMAIL"),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().default("redis://:jobplatform@localhost:6381"),
  KAFKA_BROKER: z.string().default("localhost:9096"),
  KAFKA_CLIENT_ID: z.string().default("worker"),
  LEASE_MS: z.coerce.number().default(30_000),
  WORKER_HEARTBEAT_MS: z.coerce.number().default(10_000),
    REPORT_DIR: z.string().default("./storage/reports"),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error(
    "Invalid environment variables:",
    parsed.error.flatten().fieldErrors,
  );
  process.exit(1);
}

export const config = {
  ...parsed.data,
  WORKER_CAPABILITIES: parsed.data.WORKER_CAPABILITIES.split(",").map((c) =>
    c.trim(),
  ),
  SERVICE_NAME: "worker",
} as const;
