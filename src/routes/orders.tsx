import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { PackageOpen } from "lucide-react";
import { loadOrders, orderStatusLabel, type StoredOrder } from "@/lib/orders";

export const Route = createFileRoute("/orders")({
  head: () => ({
    meta: [
      { title: "My orders — Punita Tandon" },
      { name: "description", content: "Track the status of your Punita Tandon Apothecary orders and view past purchases." },
      { property: "og:title", content: "My orders — Punita Tandon" },
      { property: "og:description", content: "Track your Punita Tandon Apothecary orders and view purchase history." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: OrdersPage,
});

function formatINR(paise: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(paise);
}

function formatDate(ts: number) {
  return new Date(ts).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

function OrdersPage() {
  const [orders, setOrders] = useState<StoredOrder[] | null>(null);

  useEffect(() => {
    setOrders(loadOrders());
  }, []);

  return (
    <div className="mx-auto max-w-4xl px-6 py-16">
      <div className="mb-10 flex items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-medium tracking-tight md:text-4xl">My orders</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Orders you've placed on this device. Tap one to see items and tracking.
          </p>
        </div>
        <Link
          to="/shop"
          className="hidden shrink-0 rounded-full border border-border px-4 py-2 text-sm font-medium hover:bg-muted sm:inline-flex"
        >
          Continue shopping
        </Link>
      </div>

      {orders === null ? (
        <div className="rounded-3xl bg-card p-12 text-center ring-1 ring-border/60">
          <p className="text-sm text-muted-foreground">Loading your orders…</p>
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-3xl bg-card p-12 text-center ring-1 ring-border/60">
          <PackageOpen className="mx-auto size-10 text-muted-foreground" aria-hidden />
          <h2 className="mt-4 text-lg font-medium">No orders yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Once you complete a purchase, it'll show up here and you can track its journey to your door.
          </p>
          <Link
            to="/shop"
            className="mt-6 inline-flex rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground"
          >
            Shop the collection
          </Link>
        </div>
      ) : (
        <ul className="space-y-4">
          {orders.map((o) => {
            const preview = o.items.slice(0, 3).map((i) => i.name).join(", ");
            const extra = o.items.length > 3 ? ` +${o.items.length - 3} more` : "";
            return (
              <li key={o.orderId}>
                <Link
                  to="/orders/$id"
                  params={{ id: o.orderId }}
                  className="block rounded-2xl bg-card p-6 ring-1 ring-border/60 transition-colors hover:ring-primary/40"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span className="font-mono">{o.orderId}</span>
                        <span aria-hidden>•</span>
                        <span>{formatDate(o.createdAt)}</span>
                      </div>
                      <p className="mt-2 truncate text-sm text-foreground/90">
                        {preview}
                        {extra}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="inline-flex rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                        {orderStatusLabel(o)}
                      </span>
                      <div className="mt-2 text-sm font-medium">{formatINR(o.total)}</div>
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