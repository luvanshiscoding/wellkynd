import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { adminListOrders, adminListUsers } from "@/lib/admin.functions";
import { formatINR } from "@/lib/products";

export const Route = createFileRoute("/_authenticated/_admin/")({
  head: () => ({ meta: [{ title: "Admin — Overview" }, { name: "robots", content: "noindex" }] }),
  component: AdminOverview,
});

function AdminOverview() {
  const orders = useQuery({ queryKey: ["admin", "orders"], queryFn: () => adminListOrders() });
  const users = useQuery({ queryKey: ["admin", "users"], queryFn: () => adminListUsers() });

  const totalRevenue = (orders.data?.orders ?? []).reduce((s, o: any) => s + (o.total_inr ?? 0), 0);
  const orderCount = orders.data?.orders.length ?? 0;
  const userCount = users.data?.users.length ?? 0;

  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <Stat label="Total revenue" value={formatINR(totalRevenue)} />
      <Stat label="Orders" value={String(orderCount)} />
      <Stat label="Registered users" value={String(userCount)} />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-card p-6 ring-1 ring-border/60">
      <p className="text-xs uppercase tracking-widest text-muted-foreground">{label}</p>
      <p className="mt-2 text-2xl font-medium">{value}</p>
    </div>
  );
}