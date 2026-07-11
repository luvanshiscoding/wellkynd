import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { adminListUsers, adminSetUserRole } from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/_admin/users")({
  head: () => ({ meta: [{ title: "Admin — Users" }, { name: "robots", content: "noindex" }] }),
  component: AdminUsers,
});

function AdminUsers() {
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin", "users"],
    queryFn: () => adminListUsers(),
  });
  const setRole = useMutation({
    mutationFn: (v: { user_id: string; role: "admin" | "customer"; grant: boolean }) => adminSetUserRole({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "users"] }),
  });

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (error) return <p className="text-sm text-destructive">{(error as Error).message}</p>;
  const users = data?.users ?? [];

  return (
    <div className="overflow-x-auto rounded-2xl ring-1 ring-border/60">
      <table className="w-full text-sm">
        <thead className="bg-muted/50 text-left text-xs uppercase tracking-widest">
          <tr>
            <th className="p-3">Name</th>
            <th className="p-3">Phone</th>
            <th className="p-3">Joined</th>
            <th className="p-3">Role</th>
            <th className="p-3"></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/50">
          {users.map((u: any) => {
            const isAdmin = (u.roles ?? []).includes("admin");
            return (
              <tr key={u.id}>
                <td className="p-3 font-medium">{u.full_name ?? "—"}</td>
                <td className="p-3 text-xs">{u.phone ?? "—"}</td>
                <td className="p-3 text-xs text-muted-foreground">{new Date(u.created_at).toLocaleDateString()}</td>
                <td className="p-3 text-xs">{isAdmin ? "Admin" : "Customer"}</td>
                <td className="p-3 text-right">
                  <button
                    type="button"
                    disabled={setRole.isPending}
                    onClick={() => setRole.mutate({ user_id: u.id, role: "admin", grant: !isAdmin })}
                    className="rounded-full px-3 py-1 text-xs ring-1 ring-border hover:bg-muted disabled:opacity-60"
                  >
                    {isAdmin ? "Revoke admin" : "Make admin"}
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}