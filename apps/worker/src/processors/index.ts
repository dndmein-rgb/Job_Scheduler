import { sendEmailProcessor } from "./send-email.processor.js";

type Processor = (payload: unknown) => Promise<Record<string, unknown>>;

const registry: Record<string, Processor> = {
  SEND_EMAIL: sendEmailProcessor,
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