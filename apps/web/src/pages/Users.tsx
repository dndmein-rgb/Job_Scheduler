import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../api/client";
import { useAuth } from "../auth/auth.context";
import type { Role } from "../auth/auth.types";
type UserRow = {
  id: string;
  email: string;
  role: Role;
  tenantId: string;
  emailVerifiedAt: string | null;
  createdAt: string;
};

type UsersResponse = {
  success: true;
  data: UserRow[];
  meta: { total: number; page: number; limit: number; totalPages: number };
};

export function Users() {
  const qc = useQueryClient();
  const { user: me } = useAuth();

  const list = useQuery({
    queryKey: ["users"],
    queryFn: () => apiFetch<UsersResponse>("/admin/users?limit=100"),
  });

  const changeRole = useMutation({
    mutationFn: ({ id, role }: { id: string; role: Role }) =>
      apiFetch(`/admin/users/${id}/role`, {
        method: "PATCH",
        body: JSON.stringify({ role }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["users"] }),
  });

  if (list.isLoading) return <p className="text-slate-400">Loading users…</p>;
  if (list.isError) return <p className="text-red-400">{(list.error as Error).message}</p>;

  const users = list.data?.data ?? [];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Users</h1>
        <p className="text-sm text-slate-400">{list.data?.meta.total ?? users.length} total</p>
      </div>

      {changeRole.isError && (
        <p className="text-sm text-red-400">{(changeRole.error as Error).message}</p>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-700">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-900 text-slate-400">
            <tr>
              <th className="px-3 py-2">Email</th>
              <th className="px-3 py-2">Role</th>
              <th className="px-3 py-2">Verified</th>
              <th className="px-3 py-2">Created</th>
              <th className="px-3 py-2">Action</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => {
              const isSelf = u.id === me?.id;
              const nextRole: Role = u.role === "ADMIN" ? "USER" : "ADMIN";
              return (
                <tr key={u.id} className="border-t border-slate-800">
                  <td className="px-3 py-2">
                    {u.email} {isSelf && <span className="text-xs text-slate-500">(you)</span>}
                  </td>
                  <td className="px-3 py-2">{u.role}</td>
                  <td className="px-3 py-2">{u.emailVerifiedAt ? "Yes" : "No"}</td>
                  <td className="px-3 py-2 text-slate-400">
                    {new Date(u.createdAt).toLocaleDateString()}
                  </td>
                  <td className="px-3 py-2">
                    <button
                      disabled={isSelf || changeRole.isPending}
                      onClick={() => changeRole.mutate({ id: u.id, role: nextRole })}
                      className="text-xs text-indigo-400 hover:underline disabled:cursor-not-allowed disabled:text-slate-600 disabled:no-underline"
                    >
                      {u.role === "ADMIN" ? "Demote to user" : "Promote to admin"}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}