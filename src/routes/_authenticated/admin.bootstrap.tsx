import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { adminExists, bootstrapFirstAdmin, isCurrentUserAdmin } from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin/bootstrap")({
  ssr: false,
  head: () => ({ meta: [{ title: "Admin access" }, { name: "robots", content: "noindex" }] }),
  component: BootstrapPage,
  errorComponent: ({ error }) => (
    <div className="mx-auto max-w-lg px-6 py-24 text-center">
      <p className="text-[10px] uppercase tracking-widest text-accent">Admin access</p>
      <h1 className="mt-2 text-2xl font-medium">Something went wrong</h1>
      <p className="mt-3 text-sm text-muted-foreground">{(error as Error)?.message ?? "Please refresh and try again."}</p>
      <Link to="/" className="mt-6 inline-flex rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground">Back to home</Link>
    </div>
  ),
});

function BootstrapPage() {
  const navigate = useNavigate();
  const [secret, setSecret] = useState("");
  const { data, refetch, isLoading, error } = useQuery({
    queryKey: ["is-admin"],
    queryFn: () => isCurrentUserAdmin(),
    retry: false,
  });
  const { data: existsData, isLoading: existsLoading } = useQuery({
    queryKey: ["admin-exists"],
    queryFn: () => adminExists(),
    retry: false,
  });
  const mut = useMutation({
    mutationFn: () => bootstrapFirstAdmin({ data: { secret } }),
    onSuccess: async () => {
      await refetch();
      void navigate({ to: "/admin" });
    },
  });

  useEffect(() => {
    if (data?.admin) void navigate({ to: "/admin", replace: true });
  }, [data?.admin, navigate]);

  const checking = isLoading || existsLoading;
  const hasAdmin = Boolean(existsData?.exists);

  if (!checking && hasAdmin && !data?.admin) {
    return (
      <div className="mx-auto max-w-lg px-6 py-24 text-center">
        <p className="text-[10px] uppercase tracking-widest text-accent">Restricted</p>
        <h1 className="mt-2 text-2xl font-medium">Admin access is by invite only</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          An administrator already runs this store. Ask them to grant you access from the Users panel.
        </p>
        <Link to="/" className="mt-6 inline-flex rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground">
          Back to home
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg px-6 py-24 text-center">
      <p className="text-[10px] uppercase tracking-widest text-accent">Admin access</p>
      <h1 className="mt-2 text-2xl font-medium">
        {checking ? "Checking your access…" : data?.admin ? "Redirecting to admin…" : "Set up the first admin"}
      </h1>
      <p className="mt-4 text-sm text-muted-foreground">
        Enter the one-time setup key configured on the server to claim admin access. This works only
        once — afterwards, only existing admins can grant access to others.
      </p>
      {error ? (
        <p className="mt-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {(error as Error).message}
        </p>
      ) : null}
      {mut.error ? (
        <p className="mt-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {(mut.error as Error).message}
        </p>
      ) : null}
      <input
        type="password"
        value={secret}
        onChange={(e) => setSecret(e.target.value)}
        autoComplete="off"
        placeholder="One-time setup key"
        className="mt-6 w-full rounded-xl border border-border bg-background px-4 py-3 text-sm"
      />
      <button
        type="button"
        onClick={() => mut.mutate(undefined)}
        disabled={mut.isPending || checking || secret.trim().length === 0 || Boolean(data?.admin) || hasAdmin}
        className="mt-4 inline-flex rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground disabled:opacity-60"
      >
        {mut.isPending ? "Claiming…" : "Claim admin access"}
      </button>
      <p className="mt-6 text-xs text-muted-foreground">
        Already an admin? <Link to="/admin" className="underline">Open admin dashboard</Link>
      </p>
    </div>
  );
}