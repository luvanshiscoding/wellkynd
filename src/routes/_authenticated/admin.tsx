import { createFileRoute, Link, Outlet, redirect } from "@tanstack/react-router";
import { isCurrentUserAdmin } from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/_admin")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    try {
      const { admin } = await isCurrentUserAdmin();
      if (!admin) throw redirect({ to: "/admin-bootstrap", search: { next: location.href } });
    } catch (err) {
      if ((err as { isRedirect?: boolean })?.isRedirect) throw err;
      throw redirect({ to: "/admin-bootstrap", search: { next: location.href } });
    }
  },
  component: AdminLayout,
});

function AdminLayout() {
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