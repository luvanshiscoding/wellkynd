import { createFileRoute, Link, Outlet, useMatches } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { PackageOpen } from "lucide-react";
import { listMyOrders, formatOrderNumber, type UserOrder } from "@/lib/user-orders.functions";
import { products } from "@/lib/products";

export const Route = createFileRoute("/_authenticated/orders")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "My orders — Wellkynd" },
      { name: "description", content: "Track the status of your Wellkynd orders and view past purchases." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: OrdersRoute,
});

function formatINR(paise: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(paise);
}
function formatDate(ts: string | number) {
  return new Date(ts).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

const STATUS_LABELS: Record<string, string> = {
  paid: "Order placed",
  cod_pending: "Order placed — pay on delivery",
  packed: "Packed",
  shipped: "Shipped",
  delivered: "Delivered",
  refunded: "Refunded",
  cancelled: "Cancelled",
};
const STATUS_TONE: Record<string, string> = {
  paid: "bg-primary/10 text-primary",
  cod_pending: "bg-primary/10 text-primary",
  packed: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
  shipped: "bg-blue-500/10 text-blue-700 dark:text-blue-300",
  delivered: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  refunded: "bg-muted text-muted-foreground",
  cancelled: "bg-destructive/10 text-destructive",
};
function statusLabel(s: string) { return STATUS_LABELS[s] ?? s; }
function statusClass(s: string) { return STATUS_TONE[s] ?? "bg-primary/10 text-primary"; }

function firstImageForOrder(o: UserOrder): string | undefined {
  for (const it of o.items ?? []) {
    const p = products.find((x) => x.slug === it.slug);
    if (p?.image) return p.image;
  }
  return undefined;
}
function itemsPreview(o: UserOrder): string {
  const names = (o.items ?? []).map((it) => {
    const p = products.find((x) => x.slug === it.slug);
    return `${p?.name ?? it.slug} × ${it.qty}`;
  });
  const first = names.slice(0, 3).join(", ");
  const extra = names.length > 3 ? ` +${names.length - 3} more` : "";
  return first + extra;
}

function OrdersRoute() {
  const matches = useMatches();
  const isDetail = matches.some((match) => match.routeId === "/_authenticated/orders/$id");
  return isDetail ? <Outlet /> : <OrdersPage />;
}

function OrdersPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["my", "orders"],
    queryFn: () => listMyOrders(),
  });
  const orders = data?.orders ?? null;

  return (
    <div className="mx-auto max-w-4xl px-6 py-16">
      <div className="mb-10 flex items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-medium tracking-tight md:text-4xl">My orders</h1>
          <p className="mt-2 text-sm text-muted-foreground">Tap an order to see items and tracking.</p>
        </div>
        <Link to="/shop" className="hidden shrink-0 rounded-full border border-border px-4 py-2 text-sm font-medium hover:bg-muted sm:inline-flex">
          Continue shopping
        </Link>
      </div>

      {isLoading || orders === null ? (
        <div className="rounded-3xl bg-card p-12 text-center ring-1 ring-border/60"><p className="text-sm text-muted-foreground">Loading your orders…</p></div>
      ) : error ? (
        <div className="rounded-3xl bg-card p-12 text-center ring-1 ring-border/60"><p className="text-sm text-destructive">{(error as Error).message}</p></div>
      ) : orders.length === 0 ? (
        <div className="rounded-3xl bg-card p-12 text-center ring-1 ring-border/60">
          <PackageOpen className="mx-auto size-10 text-muted-foreground" aria-hidden />
          <h2 className="mt-4 text-lg font-medium">No orders yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">Once you complete a purchase, it'll show up here.</p>
          <Link to="/shop" className="mt-6 inline-flex rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground">Shop the collection</Link>
        </div>
      ) : (
        <ul className="space-y-4">
          {orders.map((o) => {
            const preview = itemsPreview(o);
            const image = firstImageForOrder(o);
            return (
              <li key={o.id}>
                <Link to="/orders/$id" params={{ id: o.id }} className="block rounded-2xl bg-card p-6 ring-1 ring-border/60 transition-colors hover:ring-primary/40">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex min-w-0 flex-1 items-start gap-4">
                      {image ? (
                        <img src={image} alt="" className="size-16 shrink-0 rounded-xl object-cover ring-1 ring-border" loading="lazy" />
                      ) : (
                        <div className="size-16 shrink-0 rounded-xl bg-muted" aria-hidden />
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <span className="font-medium text-foreground">{formatOrderNumber(o.order_number)}</span>
                          <span aria-hidden>•</span>
                          <span>{formatDate(o.created_at)}</span>
                        </div>
                        <p className="mt-2 truncate text-sm text-foreground/90">{preview}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className={"inline-flex rounded-full px-3 py-1 text-xs font-semibold " + statusClass(o.status)}>{statusLabel(o.status)}</span>
                      <div className="mt-2 text-sm font-medium">{formatINR(o.total_inr)}</div>
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}