import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../api/client";

const TYPES = ["SEND_EMAIL", "GENERATE_REPORT", "PROCESS_WEBHOOK", "CLEANUP"] as const;
type JobTypeOption = (typeof TYPES)[number];

type Schedule = {
  id: string;
  name: string;
  type: string;
  payload: unknown;
  intervalMinutes: number;
  enabled: boolean;
  nextRunAt: string;
  tenantId: string;
};
type ListResponse = { success: true; data: Schedule[] };

export function Schedules() {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [type, setType] = useState<JobTypeOption>("CLEANUP");
  const [everyMinutes, setEveryMinutes] = useState(1440);
  const [payloadText, setPayloadText] = useState('{\n  "olderThanDays": 30\n}');
  const [formError, setFormError] = useState<string | null>(null);

  const list = useQuery({
    queryKey: ["schedules"],
    queryFn: () => apiFetch<ListResponse>("/admin/schedules"),
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ["schedules"] });

  const create = useMutation({
    mutationFn: () => {
      let payload: unknown;
      try {
        payload = JSON.parse(payloadText);
      } catch {
        throw new Error("Payload must be valid JSON");
      }
      return apiFetch("/admin/schedules", {
        method: "POST",
        body: JSON.stringify({ name, type, payload, intervalMinutes: everyMinutes }),
      });
    },
    onSuccess: () => {
      setName("");
      setFormError(null);
      void invalidate();
    },
    onError: (err) => setFormError((err as Error).message),
  });

  const toggle = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      apiFetch(`/admin/schedules/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ enabled }),
      }),
    onSuccess: invalidate,
  });

  const remove = useMutation({
    mutationFn: (id: string) => apiFetch(`/admin/schedules/${id}`, { method: "DELETE" }),
    onSuccess: invalidate,
  });

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    create.mutate();
  }

  const rows = list.data?.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Schedules</h1>
        <p className="text-sm text-slate-400">Recurring jobs that the scheduler fires on an interval</p>
      </div>

      <form onSubmit={onSubmit} className="grid gap-3 rounded-xl border border-slate-700 bg-slate-900 p-4 md:grid-cols-2">
        {formError && (
          <p className="md:col-span-2 text-sm text-red-400">{formError}</p>
        )}
        <input
          required
          placeholder="Name (e.g. Nightly cleanup)"
          className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <select
          className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
          value={type}
          onChange={(e) => setType(e.target.value as JobTypeOption)}
        >
          {TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <label className="space-y-1 text-sm">
          <span className="text-slate-400">Every (minutes)</span>
          <input
            type="number"
            min={1}
            required
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
            value={everyMinutes}
            onChange={(e) => setEveryMinutes(Number(e.target.value))}
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-slate-400">Payload (JSON)</span>
          <textarea
            rows={4}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs"
            value={payloadText}
            onChange={(e) => setPayloadText(e.target.value)}
          />
        </label>
        <button
          type="submit"
          disabled={create.isPending}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium hover:bg-indigo-500 disabled:opacity-50 md:col-span-2"
        >
          {create.isPending ? "Creating…" : "Create schedule"}
        </button>
      </form>

      <div className="overflow-hidden rounded-xl border border-slate-700">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-900 text-slate-400">
            <tr>
              <th className="px-3 py-2">Name</th>
              <th className="px-3 py-2">Type</th>
              <th className="px-3 py-2">Every</th>
              <th className="px-3 py-2">Next run</th>
              <th className="px-3 py-2">Enabled</th>
              <th className="px-3 py-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.id} className="border-t border-slate-800">
                <td className="px-3 py-2">{s.name}</td>
                <td className="px-3 py-2">{s.type}</td>
                <td className="px-3 py-2">{s.intervalMinutes} min</td>
                <td className="px-3 py-2 text-slate-400">
                  {new Date(s.nextRunAt).toLocaleString()}
                </td>
                <td className="px-3 py-2">{s.enabled ? "Yes" : "No"}</td>
                <td className="px-3 py-2">
                  <div className="flex gap-3 text-xs">
                    <button
                      onClick={() => toggle.mutate({ id: s.id, enabled: !s.enabled })}
                      className="text-indigo-400 hover:underline"
                    >
                      {s.enabled ? "Pause" : "Resume"}
                    </button>
                    <button
                      onClick={() => remove.mutate(s.id)}
                      className="text-red-400 hover:underline"
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-slate-500">
                  No schedules yet
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}