import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, ShieldCheck } from "lucide-react";
import { adminListAdmins, adminSearchUserByEmail, adminSetUserRole } from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin/users")({
  head: () => ({ meta: [{ title: "Admin — Users" }, { name: "robots", content: "noindex" }] }),
  component: AdminUsers,
});

type SearchResult = { id: string; email: string | null; full_name: string | null; is_admin: boolean };

function AdminUsers() {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<SearchResult[] | null>(null);

  const admins = useQuery({
    queryKey: ["admin", "admins"],
    queryFn: () => adminListAdmins(),
  });

  const search = useMutation({
    mutationFn: (query: string) => adminSearchUserByEmail({ data: { q: query } }),
    onSuccess: (data) => setResults(data.results as SearchResult[]),
  });

  const setRole = useMutation({
    mutationFn: (v: { user_id: string; role: "admin" | "customer"; grant: boolean }) =>
      adminSetUserRole({ data: v }),
    onSuccess: async (_data, vars) => {
      await qc.invalidateQueries({ queryKey: ["admin", "admins"] });
      if (results) {
        setResults(results.map((r) => (r.id === vars.user_id ? { ...r, is_admin: vars.grant } : r)));
      }
    },
  });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const query = q.trim();
    if (query.length < 2) return;
    search.mutate(query);
  }

  return (
    <div className="space-y-8">
      <section>
        <h2 className="text-sm font-semibold">Grant admin access</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Find a user by email, then grant them admin access. Only registered users appear in results.
        </p>
        <form onSubmit={submit} className="mt-4 flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by email address"
              className="w-full rounded-full bg-background py-2.5 pl-10 pr-4 text-sm ring-1 ring-border focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
          <button
            type="submit"
            disabled={search.isPending || q.trim().length < 2}
            className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60"
          >
            {search.isPending ? "Searching…" : "Search"}
          </button>
        </form>
        {search.error ? (
          <p className="mt-3 text-xs text-destructive">{(search.error as Error).message}</p>
        ) : null}

        {results !== null ? (
          <div className="mt-4 overflow-hidden rounded-2xl ring-1 ring-border/60">
            {results.length === 0 ? (
              <p className="p-4 text-xs text-muted-foreground">No users match "{q}".</p>
            ) : (
              <ul className="divide-y divide-border/50">
                {results.map((u) => (
                  <li key={u.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{u.email ?? "—"}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {u.full_name ?? "No name"} · {u.is_admin ? "Admin" : "Customer"}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={setRole.isPending}
                      onClick={() => setRole.mutate({ user_id: u.id, role: "admin", grant: !u.is_admin })}
                      className="shrink-0 rounded-full px-3 py-1 text-xs ring-1 ring-border hover:bg-muted disabled:opacity-60"
                    >
                      {u.is_admin ? "Revoke admin" : "Make admin"}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}
      </section>

      <section>
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <ShieldCheck className="size-4" /> Current admins
        </h2>
        <div className="mt-3 overflow-hidden rounded-2xl ring-1 ring-border/60">
          {admins.isLoading ? (
            <p className="p-4 text-xs text-muted-foreground">Loading…</p>
          ) : admins.error ? (
            <p className="p-4 text-xs text-destructive">{(admins.error as Error).message}</p>
          ) : (admins.data?.admins ?? []).length === 0 ? (
            <p className="p-4 text-xs text-muted-foreground">No admins yet.</p>
          ) : (
            <ul className="divide-y divide-border/50">
              {(admins.data?.admins ?? []).map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{a.email ?? "—"}</p>
                    <p className="truncate text-xs text-muted-foreground">{a.full_name ?? "No name"}</p>
                  </div>
                  <button
                    type="button"
                    disabled={setRole.isPending}
                    onClick={() => setRole.mutate({ user_id: a.id, role: "admin", grant: false })}
                    className="shrink-0 rounded-full px-3 py-1 text-xs ring-1 ring-border hover:bg-muted disabled:opacity-60"
                  >
                    Revoke admin
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}