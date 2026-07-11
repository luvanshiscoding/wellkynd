import { createFileRoute, Link, Outlet, useLocation } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { isCurrentUserAdmin } from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin")({
  ssr: false,
  component: AdminLayout,
});

function AdminLayout() {
  const location = useLocation();
  if (location.pathname === "/admin/bootstrap") return <Outlet />;

  const { data, isLoading } = useQuery({
    queryKey: ["is-admin"],
    queryFn: () => isCurrentUserAdmin(),
    retry: false,
    staleTime: 60_000,
  });

  if (isLoading) {
    return <div className="mx-auto max-w-6xl px-6 py-16 text-sm text-muted-foreground">Checking access…</div>;
  }

  if (!data?.admin) {
    return (
      <div className="mx-auto max-w-lg px-6 py-24 text-center">
        <p className="text-[10px] uppercase tracking-widest text-accent">Restricted</p>
        <h1 className="mt-2 text-2xl font-medium">You don't have admin access</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          This area is for store administrators. If you think this is a mistake, ask an existing admin to grant you access.
        </p>
        <Link to="/" className="mt-6 inline-flex rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground">
          Back to home
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-6 py-10">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[10px] uppercase tracking-widest text-accent">Internal</p>
          <h1 className="text-2xl font-medium">Admin dashboard</h1>
        </div>
        <nav className="flex flex-wrap gap-2 text-sm">
          <TabLink to="/admin">Overview</TabLink>
          <TabLink to="/admin/orders">Orders</TabLink>
          <TabLink to="/admin/products">Products</TabLink>
          <TabLink to="/admin/users">Users</TabLink>
          <TabLink to="/admin/feedback">Feedback</TabLink>
        </nav>
      </div>
      <Outlet />
    </div>
  );
}

function TabLink({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <Link
      to={to}
      activeOptions={{ exact: true }}
      className="rounded-full px-4 py-1.5 ring-1 ring-border text-foreground/80 hover:bg-muted [&.active]:bg-primary [&.active]:text-primary-foreground [&.active]:ring-primary"
    >
      {children}
    </Link>
  );
}