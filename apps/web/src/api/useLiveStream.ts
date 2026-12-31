import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getToken, refreshSession } from "./client";

const BASE = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:3010";

type Snapshot = { stats: unknown; queues: unknown; outbox: unknown };

/**
 * Reads the admin SSE stream and writes each snapshot into the same React Query keys
 * the pages already use. Pages keep their polling as a fallback.
 * Reconnects every 3 seconds if the connection drops.
 */
export function useLiveStream(enabled: boolean): void {
  const qc = useQueryClient();

  useEffect(() => {
    if (!enabled) return;

    const controller = new AbortController();
    let retryTimer: ReturnType<typeof setTimeout> | undefined;

    const applySnapshot = (snap: Snapshot) => {
      qc.setQueryData(["stats"], { success: true, data: snap.stats });
      qc.setQueryData(["queues"], { success: true, data: snap.queues });
      qc.setQueryData(["outbox"], { success: true, data: snap.outbox });
    };

    const connect = async (): Promise<void> => {
      try {
        if (!getToken() && !(await refreshSession())) throw new Error("no session");

        const res = await fetch(`${BASE}/admin/stream`, {
          headers: {
            Authorization: `Bearer ${getToken() ?? ""}`,
            Accept: "text/event-stream",
          },
          credentials: "include",
          signal: controller.signal,
        });

        if (res.status === 401) {
          await refreshSession();
          throw new Error("unauthorized");
        }
        if (!res.ok || !res.body) throw new Error(`stream HTTP ${res.status}`);

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });

          // SSE events are separated by a blank line.
          let boundary = buffer.indexOf("\n\n");
          while (boundary !== -1) {
            const block = buffer.slice(0, boundary);
            buffer = buffer.slice(boundary + 2);
            const dataLine = block.split("\n").find((l) => l.startsWith("data: "));
            if (dataLine) {
              applySnapshot(JSON.parse(dataLine.slice(6)) as Snapshot);
            }
            boundary = buffer.indexOf("\n\n");
          }
        }
      } catch {
        // Fall through to reconnect below.
      }

      if (!controller.signal.aborted) {
        retryTimer = setTimeout(() => void connect(), 3000);
      }
    };

    void connect();

    return () => {
      controller.abort();
      clearTimeout(retryTimer);
    };
  }, [enabled, qc]);
}