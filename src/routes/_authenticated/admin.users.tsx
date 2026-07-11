import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Search, ShieldCheck, Users } from "lucide-react";
import {
  adminListAdmins,
  adminListUsersPaginated,
  adminSearchUserByEmail,
  adminSetUserRole,
} from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin/users")({
  head: () => ({ meta: [{ title: "Admin — Users" }, { name: "robots", content: "noindex" }] }),
  component: AdminUsers,
});

type SearchResult = { id: string; email: string | null; full_name: string | null; is_admin: boolean };

function AdminUsers() {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [usersQuery, setUsersQuery] = useState("");
  const [usersQueryDebounced, setUsersQueryDebounced] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 25;

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    const t = setTimeout(() => {
      setUsersQueryDebounced(usersQuery.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [usersQuery]);

  const admins = useQuery({
    queryKey: ["admin", "admins"],
    queryFn: () => adminListAdmins(),
  });

  const allUsers = useQuery({
    queryKey: ["admin", "all-users", usersQueryDebounced, page, pageSize],
    queryFn: () =>
      adminListUsersPaginated({ data: { q: usersQueryDebounced, page, pageSize } }),
    placeholderData: keepPreviousData,
  });

  const search = useQuery({
    queryKey: ["admin", "user-search", debounced],
    queryFn: () => adminSearchUserByEmail({ data: { q: debounced } }),
    enabled: debounced.length >= 2,
    staleTime: 30_000,
  });
  const results = (search.data?.results ?? null) as SearchResult[] | null;

  const setRole = useMutation({
    mutationFn: (v: { user_id: string; role: "admin" | "customer"; grant: boolean }) =>
      adminSetUserRole({ data: v }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["admin", "admins"] });
      await qc.invalidateQueries({ queryKey: ["admin", "user-search"] });
      await qc.invalidateQueries({ queryKey: ["admin", "all-users"] });
    },
  });

  const totalUsers = allUsers.data?.total ?? 0;
  const totalPages = allUsers.data?.totalPages ?? 1;

  return (
    <div className="space-y-8">
      <section>
        <h2 className="text-sm font-semibold">Grant admin access</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Start typing an email to find registered users, then grant them admin access.
        </p>
        <div className="relative mt-4">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by email address"
            className="w-full rounded-full bg-background py-2.5 pl-10 pr-4 text-sm ring-1 ring-border focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>
        {search.error ? (
          <p className="mt-3 text-xs text-destructive">{(search.error as Error).message}</p>
        ) : null}

        {debounced.length < 2 ? null : search.isLoading ? (
          <p className="mt-4 text-xs text-muted-foreground">Searching…</p>
        ) : results !== null ? (
          <div className="mt-4 overflow-hidden rounded-2xl ring-1 ring-border/60">
            {results.length === 0 ? (
              <p className="p-4 text-xs text-muted-foreground">No users match "{debounced}".</p>
            ) : (
              <ul className="divide-y divide-border/50">
                {results.map((u) => (
                  <li key={u.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{u.full_name ?? "No name"}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {u.email ?? "—"} · {u.is_admin ? "Admin" : "Customer"}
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
          <Users className="size-4" /> All registered users
          {allUsers.data ? (
            <span className="text-xs font-normal text-muted-foreground">({totalUsers})</span>
          ) : null}
        </h2>
        <div className="relative mt-3">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={usersQuery}
            onChange={(e) => setUsersQuery(e.target.value)}
            placeholder="Filter by email or name"
            className="w-full rounded-full bg-background py-2.5 pl-10 pr-4 text-sm ring-1 ring-border focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>
        <div className="mt-3 overflow-hidden rounded-2xl ring-1 ring-border/60">
          {allUsers.isLoading ? (
            <p className="p-4 text-xs text-muted-foreground">Loading…</p>
          ) : allUsers.error ? (
            <p className="p-4 text-xs text-destructive">{(allUsers.error as Error).message}</p>
          ) : (allUsers.data?.users ?? []).length === 0 ? (
            <p className="p-4 text-xs text-muted-foreground">No users yet.</p>
          ) : (
            <ul className="divide-y divide-border/50">
              {(allUsers.data?.users ?? []).map((u: SearchResult & { created_at: string }) => (
                <li key={u.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{u.full_name ?? "No name"}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {u.email ?? "—"} · Joined {new Date(u.created_at).toLocaleDateString()} · {u.is_admin ? "Admin" : "Customer"}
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
        {totalUsers > pageSize ? (
          <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
            <span>
              Page {page} of {totalPages} · {totalUsers} users
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1 || allUsers.isFetching}
                className="flex items-center gap-1 rounded-full px-3 py-1 ring-1 ring-border hover:bg-muted disabled:opacity-50"
              >
                <ChevronLeft className="size-3" /> Prev
              </button>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages || allUsers.isFetching}
                className="flex items-center gap-1 rounded-full px-3 py-1 ring-1 ring-border hover:bg-muted disabled:opacity-50"
              >
                Next <ChevronRight className="size-3" />
              </button>
            </div>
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
                    <p className="truncate font-medium">{a.full_name ?? "No name"}</p>
                    <p className="truncate text-xs text-muted-foreground">{a.email ?? "—"}</p>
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