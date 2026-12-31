import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { apiFetch } from "../api/client";

type Worker = {
  id: string;
  capabilities: string[];
  status: string;
  lastHeartbeatAt: string;
  registeredAt: string;
};

type WorkersResponse = { success: true; data: Worker[] };

type WorkerDetail = {
  worker: Worker;
  activeJobs: Array<{
    id: string;
    type: string;
    attempts: number;
    progress: number | null;
    startedAt: string | null;
    tenantId: string;
  }>;
  completedCount: number;
  failedCount: number;
};
type WorkerDetailResponse = { success: true; data: WorkerDetail };

export function Workers() {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const list = useQuery({
    queryKey: ["workers"],
    queryFn: () => apiFetch<WorkersResponse>("/workers"),
    refetchInterval: 5000,
  });

  const detail = useQuery({
    queryKey: ["worker", selectedId],
    queryFn: () => apiFetch<WorkerDetailResponse>(`/workers/${selectedId}/detail`),
    enabled: selectedId !== null,
    refetchInterval: 3000,
  });

  if (list.isLoading) return <p className="text-slate-400">Loading workers…</p>;
  if (list.isError) return <p className="text-red-400">{(list.error as Error).message}</p>;

  const workers = list.data?.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Workers</h1>
        <p className="text-sm text-slate-400">{workers.length} registered</p>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {workers.map((w) => (
          <button
            key={w.id}
            onClick={() => setSelectedId(w.id)}
            className={`rounded-xl border p-4 text-left ${
              selectedId === w.id
                ? "border-indigo-500 bg-indigo-950/40"
                : "border-slate-700 bg-slate-900 hover:bg-slate-800"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-mono text-sm">{w.id}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-xs ${
                  w.status === "ONLINE"
                    ? "bg-emerald-900 text-emerald-200"
                    : "bg-slate-700 text-slate-300"
                }`}
              >
                {w.status}
              </span>
            </div>
            <p className="mt-2 text-xs text-slate-400">
              Capabilities: {w.capabilities?.join(", ") || "—"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Heartbeat: {new Date(w.lastHeartbeatAt).toLocaleString()}
            </p>
          </button>
        ))}
        {workers.length === 0 && <p className="text-slate-500">No workers registered yet.</p>}
      </div>

      {selectedId && (
        <section className="rounded-xl border border-slate-700 bg-slate-900 p-4">
          <h2 className="mb-4 text-sm font-medium text-slate-300">Worker {selectedId}</h2>

          {detail.isLoading && <p className="text-sm text-slate-500">Loading…</p>}
          {detail.isError && (
            <p className="text-sm text-red-400">{(detail.error as Error).message}</p>
          )}

          {detail.data && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <Stat label="Running now" value={detail.data.data.activeJobs.length} />
                <Stat label="Completed" value={detail.data.data.completedCount} />
                <Stat label="Failed attempts" value={detail.data.data.failedCount} />
              </div>

              <div className="overflow-hidden rounded-lg border border-slate-800">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-950 text-slate-400">
                    <tr>
                      <th className="px-3 py-2">Job</th>
                      <th className="px-3 py-2">Type</th>
                      <th className="px-3 py-2">Attempt</th>
                      <th className="px-3 py-2">Progress</th>
                      <th className="px-3 py-2">Started</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.data.data.activeJobs.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-3 py-4 text-center text-slate-500">
                          Idle
                        </td>
                      </tr>
                    )}
                    {detail.data.data.activeJobs.map((j) => (
                      <tr key={j.id} className="border-t border-slate-800">
                        <td className="px-3 py-2 font-mono text-xs">
                          <Link to={`/jobs/${j.id}`} className="text-indigo-400 hover:underline">
                            {j.id.slice(0, 8)}…
                          </Link>
                        </td>
                        <td className="px-3 py-2">{j.type}</td>
                        <td className="px-3 py-2">{j.attempts}</td>
                        <td className="px-3 py-2">{j.progress != null ? `${j.progress}%` : "—"}</td>
                        <td className="px-3 py-2 text-slate-400">
                          {j.startedAt ? new Date(j.startedAt).toLocaleTimeString() : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
      <div className="text-xs uppercase tracking-wide text-slate-400">{label}</div>
      <div className="mt-1 text-xl font-semibold">{value}</div>
    </div>
  );
}