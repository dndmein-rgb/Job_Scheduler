import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "../api/client";

type TenantRow = {
  tenantId: string;
  total: number;
  byStatus: Record<string, number>;
  completed: number;
  dead: number;
  failureRate: number;
};
type TenantsResponse = { success: true; data: TenantRow[] };

const STATUS_ORDER = ["QUEUED", "RUNNING", "RETRYING", "COMPLETED", "DEAD", "CANCELLED"];

export function Tenants() {
  const tenants = useQuery({
    queryKey: ["tenants"],
    queryFn: () => apiFetch<TenantsResponse>("/admin/tenants"),
    refetchInterval: 5000,
  });

  if (tenants.isLoading) return <p className="text-slate-400">Loading tenants…</p>;
  if (tenants.isError) return <p className="text-red-400">{(tenants.error as Error).message}</p>;

  const rows = tenants.data?.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Tenants</h1>
        <p className="text-sm text-slate-400">{rows.length} tenants with jobs</p>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-700">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-900 text-slate-400">
            <tr>
              <th className="px-3 py-2">Tenant</th>
              <th className="px-3 py-2">Total</th>
              <th className="px-3 py-2">Breakdown</th>
              <th className="px-3 py-2">Failure rate</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => {
              const pct = Math.round(t.failureRate * 100);
              return (
                <tr key={t.tenantId} className="border-t border-slate-800 align-top">
                  <td className="px-3 py-2 font-mono text-xs">{t.tenantId}</td>
                  <td className="px-3 py-2">{t.total}</td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-2 text-xs">
                      {STATUS_ORDER.filter((s) => t.byStatus[s]).map((s) => (
                        <span key={s} className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">
                          {s} {t.byStatus[s]}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-32 overflow-hidden rounded bg-slate-800">
                        <div
                          className={`h-2 ${pct >= 20 ? "bg-red-500" : "bg-emerald-500"}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="text-xs text-slate-400">{pct}%</span>
                    </div>
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={4} className="px-3 py-6 text-center text-slate-500">
                  No jobs yet
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}