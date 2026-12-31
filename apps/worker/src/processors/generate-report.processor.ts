import fs from "node:fs/promises";
import path from "node:path";
import { config } from "../config/index.js";
import { prisma } from "../infrastructure/prisma.js";
import type { ProcessorContext } from "./types.js";

type ReportPayload = { format?: string };

type ReportRow = {
  id: string;
  type: string;
  status: string;
  priority: string;
  attempts: number;
  createdAt: Date;
  completedAt: Date | null;
  error: string | null;
};

const COLUMNS: Array<keyof ReportRow> = [
  "id",
  "type",
  "status",
  "priority",
  "attempts",
  "createdAt",
  "completedAt",
  "error",
];
const BATCH_SIZE = 500;
const MAX_ROWS = 10_000;

function csvCell(value: unknown): string {
  const text =
    value instanceof Date ? value.toISOString() : value == null ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function toCsv(rows: ReportRow[]): string {
  const lines = [COLUMNS.join(",")];
  for (const row of rows) {
    lines.push(COLUMNS.map((c) => csvCell(row[c])).join(","));
  }
  return `${lines.join("\n")}\n`;
}

/**
 * Reads this tenant's jobs in batches (reporting progress after each batch),
 * writes a CSV or JSON file to REPORT_DIR, and returns the file name.
 * The job-service streams the file from the same directory.
 */
export async function generateReportProcessor(
  ctx: ProcessorContext,
): Promise<Record<string, unknown>> {
  const payload = (ctx.payload ?? {}) as ReportPayload;
  const format = payload.format === "json" ? "json" : "csv";

  const total = Math.min(
    await prisma.job.count({ where: { tenantId: ctx.tenantId } }),
    MAX_ROWS,
  );

  const rows: ReportRow[] = [];
  for (let skip = 0; skip < total; skip += BATCH_SIZE) {
    const batch = await prisma.job.findMany({
      where: { tenantId: ctx.tenantId },
      orderBy: { createdAt: "desc" },
      skip,
      take: Math.min(BATCH_SIZE, total - skip),
      select: {
        id: true,
        type: true,
        status: true,
        priority: true,
        attempts: true,
        createdAt: true,
        completedAt: true,
        error: true,
      },
    });
    rows.push(...batch);
    await ctx.reportProgress(((skip + batch.length) / total) * 100);
  }

  const dir = path.resolve(config.REPORT_DIR);
  await fs.mkdir(dir, { recursive: true });

  const file = `${ctx.jobId}.${format}`;
  const body = format === "json" ? JSON.stringify(rows, null, 2) : toCsv(rows);
  await fs.writeFile(path.join(dir, file), body, "utf8");

  return { file, format, rowCount: rows.length };
}