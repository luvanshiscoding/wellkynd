import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { bootstrapFirstAdmin, isCurrentUserAdmin } from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin/bootstrap")({
  ssr: false,
  head: () => ({ meta: [{ title: "Admin access" }, { name: "robots", content: "noindex" }] }),
  component: BootstrapPage,
});

function BootstrapPage() {
  const navigate = useNavigate();
  const { data, refetch } = useQuery({
    queryKey: ["is-admin"],
    queryFn: () => isCurrentUserAdmin(),
  });
  const mut = useMutation({
    mutationFn: () => bootstrapFirstAdmin(),
    onSuccess: async () => {
      await refetch();
      void navigate({ to: "/admin" });
    },
  });

  if (data?.admin) {
    void navigate({ to: "/admin", replace: true });
    return null;
  }

  return (
    <div className="mx-auto max-w-lg px-6 py-24 text-center">
      <p className="text-[10px] uppercase tracking-widest text-accent">Admin access</p>
      <h1 className="mt-2 text-2xl font-medium">You are not an admin yet</h1>
      <p className="mt-4 text-sm text-muted-foreground">
        If no admin exists yet on this site, you can claim the first admin role. After that, only existing admins can grant access to others.
      </p>
      {mut.error ? (
        <p className="mt-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {(mut.error as Error).message}
        </p>
      ) : null}
      <button
        type="button"
        onClick={() => mut.mutate(undefined)}
        disabled={mut.isPending}
        className="mt-6 inline-flex rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground disabled:opacity-60"
      >
        {mut.isPending ? "Claiming…" : "Claim first admin role"}
      </button>
    </div>
  );
}