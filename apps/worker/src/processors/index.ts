import { sendEmailProcessor } from "./send-email.processor.js";
import { generateReportProcessor } from "./generate-report.processor.js";
import { processWebhookProcessor } from "./process-webhook.processor.js";
import { cleanupProcessor } from "./cleanup.processor.js";
import type { Processor } from "./types.js";

const registry: Record<string, Processor> = {
  SEND_EMAIL: sendEmailProcessor,
  GENERATE_REPORT: generateReportProcessor,
  PROCESS_WEBHOOK: processWebhookProcessor,
  CLEANUP: cleanupProcessor,
};

export function hasProcessor(type: string): boolean {
  return Object.hasOwn(registry, type);
}

export function getProcessor(type: string): Processor {
  if (!hasProcessor(type)) {
    throw new Error(`No processor registered for job type: ${type}`);
  }
  return registry[type]!;
}