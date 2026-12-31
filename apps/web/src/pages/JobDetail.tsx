import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, downloadFile } from "../api/client";

type Job = {
  id: string;
  type: string;
  status: string;
  priority: string;
  payload: unknown;
  result: unknown;
  error: string | null;
  attempts: number;
  maxAttempts: number;
  progress: number | null;
  tenantId: string;
  leaseOwner: string | null;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
};

type JobResponse = { success: true; data: Job };

type JobEvent = {
  eventId: string;
  eventType: string;
  occurredAt: string;
  recordedAt: string;
  published: boolean;
  details: Record<string, unknown>;
};
type EventsResponse = { success: true; data: JobEvent[] };

const EVENT_COLORS: Record<string, string> = {
  "job.created": "bg-slate-400",
  "job.queued": "bg-slate-400",
  "job.started": "bg-sky-400",
  "job.completed": "bg-emerald-400",
  "job.failed": "bg-amber-400",
  "job.retrying": "bg-amber-300",
  "job.dead": "bg-red-500",
  "job.cancelled": "bg-slate-600",
  "job.lease_expired": "bg-orange-400",
};

export function JobDetail() {
  const { id = "" } = useParams();
  const qc = useQueryClient();

  const job = useQuery({
    queryKey: ["job", id],
    queryFn: () => apiFetch<JobResponse>(`/jobs/${id}`),
    refetchInterval: 3000,
  });

  const events = useQuery({
    queryKey: ["job-events", id],
    queryFn: () => apiFetch<EventsResponse>(`/jobs/${id}/events`),
    refetchInterval: 3000,
  });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["job", id] });
    void qc.invalidateQueries({ queryKey: ["job-events", id] });
  };

  const cancel = useMutation({
    mutationFn: () => apiFetch(`/jobs/${id}/cancel`, { method: "POST" }),
    onSuccess: refresh,
  });

  const retry = useMutation({
    mutationFn: () => apiFetch(`/jobs/${id}/retry`, { method: "POST" }),
    onSuccess: refresh,
  });

  if (job.isLoading) return <p className="text-slate-400">Loading job…</p>;
  if (job.isError) return <p className="text-red-400">{(job.error as Error).message}</p>;

  const j = job.data?.data;
  if (!j) return null;

  const canCancel = ["PENDING", "SCHEDULED", "QUEUED", "RETRYING", "RUNNING"].includes(j.status);
  const canRetry = j.status === "FAILED" || j.status === "DEAD";
  const hasReport = j.type === "GENERATE_REPORT" && j.status === "COMPLETED";

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <Link to="/jobs" className="text-xs text-indigo-400 hover:underline">
            ← Jobs
          </Link>
          <h1 className="mt-1 text-2xl font-semibold">{j.type}</h1>
          <p className="font-mono text-xs text-slate-400">{j.id}</p>
        </div>
        <div className="flex gap-2">
          {hasReport && (
            <button
              onClick={() => void downloadFile(`/jobs/${j.id}/report`, `report-${j.id}.csv`)}
              className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm hover:bg-slate-800"
            >
              Download report
            </button>
          )}
          {canRetry && (
            <button
              onClick={() => retry.mutate()}
              disabled={retry.isPending}
              className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm hover:bg-indigo-500 disabled:opacity-50"
            >
              Retry
            </button>
          )}
          {canCancel && (
            <button
              onClick={() => cancel.mutate()}
              disabled={cancel.isPending}
              className="rounded-lg border border-red-500/50 px-3 py-1.5 text-sm text-red-300 hover:bg-red-950/40 disabled:opacity-50"
            >
              Cancel
            </button>
          )}
        </div>
      </div>

      {(retry.isError || cancel.isError) && (
        <p className="text-sm text-red-400">
          {((retry.error ?? cancel.error) as Error).message}
        </p>
      )}

      <section className="grid gap-3 md:grid-cols-4">
        <Field label="Status" value={j.status} />
        <Field label="Priority" value={j.priority} />
        <Field label="Attempts" value={`${j.attempts} / ${j.maxAttempts}`} />
        <Field label="Worker" value={j.leaseOwner ?? "—"} />
      </section>

      <section className="rounded-xl border border-slate-700 bg-slate-900 p-4">
        <div className="mb-2 flex justify-between text-sm">
          <span className="text-slate-300">Progress</span>
          <span className="text-slate-400">{j.progress != null ? `${j.progress}%` : "—"}</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded bg-slate-800">
          <div
            className="h-2 rounded bg-indigo-500 transition-all"
            style={{ width: `${j.progress ?? 0}%` }}
          />
        </div>
      </section>

      {j.error && (
        <section className="rounded-xl border border-red-500/40 bg-red-950/40 p-4 text-sm text-red-200">
          {j.error}
        </section>
      )}

      <section className="rounded-xl border border-slate-700 bg-slate-900 p-4">
        <h2 className="mb-4 text-sm font-medium text-slate-300">Timeline</h2>
        {events.isLoading && <p className="text-sm text-slate-500">Loading events…</p>}
        {events.data?.data.length === 0 && (
          <p className="text-sm text-slate-500">No events yet.</p>
        )}
        <ol className="space-y-4">
          {events.data?.data.map((e) => (
            <li key={e.eventId} className="flex gap-3">
              <div className="flex flex-col items-center">
                <span
                  className={`mt-1 h-3 w-3 rounded-full ${EVENT_COLORS[e.eventType] ?? "bg-slate-500"}`}
                />
                <span className="w-px flex-1 bg-slate-800" />
              </div>
              <div className="flex-1 pb-2">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-sm font-medium">{e.eventType}</span>
                  <span className="text-xs text-slate-500">
                    {new Date(e.occurredAt).toLocaleString()}
                  </span>
                </div>
                {Object.keys(e.details).length > 0 && (
                  <pre className="mt-1 overflow-x-auto rounded bg-slate-950 p-2 text-xs text-slate-400">
                    {JSON.stringify(e.details, null, 2)}
                  </pre>
                )}
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="grid gap-3 md:grid-cols-2">
        <div className="rounded-xl border border-slate-700 bg-slate-900 p-4">
          <h2 className="mb-2 text-sm font-medium text-slate-300">Payload</h2>
          <pre className="overflow-x-auto text-xs text-slate-400">
            {JSON.stringify(j.payload, null, 2)}
          </pre>
        </div>
        <div className="rounded-xl border border-slate-700 bg-slate-900 p-4">
          <h2 className="mb-2 text-sm font-medium text-slate-300">Result</h2>
          <pre className="overflow-x-auto text-xs text-slate-400">
            {j.result ? JSON.stringify(j.result, null, 2) : "—"}
          </pre>
        </div>
      </section>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-700 bg-slate-900 p-4">
      <div className="text-xs uppercase tracking-wide text-slate-400">{label}</div>
      <div className="mt-1 truncate text-sm font-medium">{value}</div>
    </div>
  );
}