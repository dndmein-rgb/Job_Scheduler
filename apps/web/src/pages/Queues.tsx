import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { apiFetch } from "../api/client";

const STATES = ["waiting", "active", "delayed", "failed", "completed"] as const;
type QueueState = (typeof STATES)[number];

type QueueCountsResponse = {
  success: true;
  data: { queue: string; counts: Record<string, number> };
};
type OutboxResponse = { success: true; data: { pending: number } };

type QueueItem = {
  bullId: string;
  name: string;
  jobId: string;
  timestamp: number;
  processedOn: number | null;
  failedReason: string | null;
  delay: number;
  job: {
    id: string;
    type: string;
    status: string;
    priority: string;
    attempts: number;
    maxAttempts: number;
    progress: number | null;
    tenantId: string;
  } | null;
};
type QueueJobsResponse = { success: true; data: QueueItem[] };

export function Queues() {
  const [state, setState] = useState<QueueState>("waiting");

  const counts = useQuery({
    queryKey: ["queues"],
    queryFn: () => apiFetch<QueueCountsResponse>("/admin/queues"),
    refetchInterval: 3000,
  });

  const outbox = useQuery({
    queryKey: ["outbox"],
    queryFn: () => apiFetch<OutboxResponse>("/admin/outbox-stats"),
    refetchInterval: 3000,
  });

  const items = useQuery({
    queryKey: ["queue-jobs", state],
    queryFn: () => apiFetch<QueueJobsResponse>(`/admin/queues/${state}/jobs?limit=50`),
    refetchInterval: 3000,
  });

  const c = counts.data?.data.counts ?? {};

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Queues</h1>
        <p className="text-sm text-slate-400">What is in BullMQ right now</p>
      </div>

      {counts.isError && (
        <p className="text-red-400">{(counts.error as Error).message}</p>
      )}

      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {STATES.map((s) => (
          <button
            key={s}
            onClick={() => setState(s)}
            className={`rounded-xl border p-4 text-left ${
              state === s
                ? "border-indigo-500 bg-indigo-950/40"
                : "border-slate-700 bg-slate-900 hover:bg-slate-800"
            }`}
          >
            <div className="text-xs uppercase tracking-wide text-slate-400">{s}</div>
            <div className="mt-1 text-2xl font-semibold">{c[s] ?? "—"}</div>
          </button>
        ))}
        <div className="rounded-xl border border-slate-700 bg-slate-900 p-4">
          <div className="text-xs uppercase tracking-wide text-slate-400">outbox pending</div>
          <div className="mt-1 text-2xl font-semibold">{outbox.data?.data.pending ?? "—"}</div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-700">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-900 text-slate-400">
            <tr>
              <th className="px-3 py-2">Job</th>
              <th className="px-3 py-2">Type</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Attempts</th>
              <th className="px-3 py-2">Progress</th>
              <th className="px-3 py-2">Queued at</th>
              <th className="px-3 py-2">Info</th>
            </tr>
          </thead>
          <tbody>
            {items.isLoading && (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-slate-500">
                  Loading…
                </td>
              </tr>
            )}
            {items.data?.data.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-slate-500">
                  Nothing in {state}
                </td>
              </tr>
            )}
            {items.data?.data.map((item) => (
              <tr key={item.bullId} className="border-t border-slate-800">
                <td className="px-3 py-2 font-mono text-xs">
                  {item.job ? (
                    <Link to={`/jobs/${item.job.id}`} className="text-indigo-400 hover:underline">
                      {item.job.id.slice(0, 8)}…
                    </Link>
                  ) : (
                    <span className="text-slate-500">{item.jobId.slice(0, 8)}… (no DB row)</span>
                  )}
                </td>
                <td className="px-3 py-2">{item.job?.type ?? item.name}</td>
                <td className="px-3 py-2">{item.job?.status ?? "—"}</td>
                <td className="px-3 py-2">
                  {item.job ? `${item.job.attempts}/${item.job.maxAttempts}` : "—"}
                </td>
                <td className="px-3 py-2">
                  {item.job?.progress != null ? `${item.job.progress}%` : "—"}
                </td>
                <td className="px-3 py-2 text-slate-400">
                  {new Date(item.timestamp).toLocaleTimeString()}
                </td>
                <td className="max-w-xs truncate px-3 py-2 text-xs text-slate-400">
                  {item.failedReason ?? (item.delay > 0 ? `delayed ${Math.round(item.delay / 1000)}s` : "")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}