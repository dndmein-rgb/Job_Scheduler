import type { ProcessorContext } from "./types.js";

type WebhookPayload = { url?: string; body?: unknown };

const TIMEOUT_MS = 5_000;

// Basic SSRF guard: https only, and no obvious private or loopback hosts.
// It does not stop DNS rebinding, so treat it as a first layer, not a full defense.
const BLOCKED_HOST = /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.0\.0\.0|\[?::1\]?)/;

function validateUrl(raw: string): URL {
  const url = new URL(raw);
  if (url.protocol !== "https:") throw new Error("Webhook URL must use https");
  if (BLOCKED_HOST.test(url.hostname)) throw new Error("Webhook host is not allowed");
  return url;
}

/**
 * POSTs the payload body to the URL. A non-2xx response or a timeout throws,
 * and the domain retry logic (attempts / maxAttempts / backoff) takes over.
 */
export async function processWebhookProcessor(
  ctx: ProcessorContext,
): Promise<Record<string, unknown>> {
  const payload = (ctx.payload ?? {}) as WebhookPayload;
  if (!payload.url) throw new Error("Missing url");

  const url = validateUrl(payload.url);
  await ctx.reportProgress(10);

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload.body ?? {}),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  if (!res.ok) throw new Error(`Webhook responded ${res.status}`);

  return { delivered: true, status: res.status, host: url.hostname };
}