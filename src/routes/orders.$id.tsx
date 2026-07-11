import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, Check, Circle } from "lucide-react";
import {
  ORDER_STAGES,
  currentStageIndex,
  estimatedDelivery,
  getOrder,
  type StoredOrder,
} from "@/lib/orders";

export const Route = createFileRoute("/orders/$id")({
  head: ({ params }) => ({
    meta: [
      { title: `Order ${params.id} — Punita Tandon` },
      { name: "description", content: "Track this Punita Tandon Apothecary order — items, payment details, and shipping status." },
      { property: "og:title", content: `Order ${params.id} — Punita Tandon` },
      { property: "og:description", content: "Track this Punita Tandon Apothecary order and view its shipping status." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: OrderDetailPage,
  notFoundComponent: OrderNotFound,
});

function formatINR(paise: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(paise);
}

function formatDateTime(ts: number) {
  return new Date(ts).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

function formatDate(d: Date) {
  return d.toLocaleDateString("en-IN", { dateStyle: "medium" });
}

function OrderNotFound() {
  return (
    <div className="mx-auto max-w-xl px-6 py-24 text-center">
      <h1 className="text-2xl font-medium tracking-tight">Order not found</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        We couldn't find that order on this device. Orders are stored per-device — try opening this page from where you placed the order.
      </p>
      <Link to="/orders" className="mt-6 inline-flex rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground">
        Back to my orders
      </Link>
    </div>
  );
}

function OrderDetailPage() {
  const { id } = Route.useParams();
  const [order, setOrder] = useState<StoredOrder | null | undefined>(undefined);

  useEffect(() => {
    setOrder(getOrder(id));
  }, [id]);

  if (order === undefined) {
    return (
      <div className="mx-auto max-w-3xl px-6 py-24 text-center text-sm text-muted-foreground">
        Loading order…
      </div>
    );
  }
  if (order === null) {
    throw notFound();
  }

  const activeIdx = currentStageIndex(order);
  const eta = estimatedDelivery(order);

  return (
    <div className="mx-auto max-w-4xl px-6 py-16">
      <Link
        to="/orders"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> All orders
      </Link>

      <div className="mt-6 rounded-3xl bg-card p-6 ring-1 ring-border/60 md:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-medium tracking-tight md:text-3xl">Order details</h1>
            <p className="mt-1 text-xs text-muted-foreground">Placed {formatDateTime(order.createdAt)}</p>
          </div>
          <div className="text-right">
            <span className="inline-flex rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
              {ORDER_STAGES[activeIdx].label}
            </span>
            <p className="mt-2 text-xs text-muted-foreground">
              Estimated delivery: <span className="font-medium text-foreground">{formatDate(eta)}</span>
            </p>
          </div>
        </div>

        <dl className="mt-6 grid gap-4 border-t border-border/60 pt-6 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted-foreground">Order number</dt>
            <dd className="mt-1 font-mono text-sm">{order.orderId}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted-foreground">Payment ID</dt>
            <dd className="mt-1 font-mono text-sm">{order.paymentId}</dd>
          </div>
        </dl>
      </div>

      <section className="mt-8 rounded-3xl bg-card p-6 ring-1 ring-border/60 md:p-8">
        <h2 className="text-lg font-medium tracking-tight">Tracking</h2>
        <ol className="mt-6 space-y-6">
          {ORDER_STAGES.map((stage, idx) => {
            const done = idx <= activeIdx;
            const current = idx === activeIdx;
            const ts = new Date(order.createdAt + stage.offsetHours * 60 * 60 * 1000);
            return (
              <li key={stage.key} className="flex gap-4">
                <div className="flex flex-col items-center">
                  <span
                    className={
                      "flex size-8 shrink-0 items-center justify-center rounded-full ring-1 " +
                      (done
                        ? "bg-primary text-primary-foreground ring-primary"
                        : "bg-background text-muted-foreground ring-border")
                    }
                  >
                    {done ? <Check className="size-4" aria-hidden /> : <Circle className="size-3" aria-hidden />}
                  </span>
                  {idx < ORDER_STAGES.length - 1 ? (
                    <span
                      className={
                        "mt-1 w-px flex-1 " + (idx < activeIdx ? "bg-primary/60" : "bg-border")
                      }
                      aria-hidden
                    />
                  ) : null}
                </div>
                <div className="pb-2">
                  <p className={"text-sm font-medium " + (current ? "text-primary" : done ? "text-foreground" : "text-muted-foreground")}>
                    {stage.label}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{stage.description}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {done ? formatDateTime(ts.getTime()) : `Expected ${formatDate(ts)}`}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="mt-8 rounded-3xl bg-card p-6 ring-1 ring-border/60 md:p-8">
        <h2 className="text-lg font-medium tracking-tight">Items</h2>
        <ul className="mt-4 divide-y divide-border">
          {order.items.map((item) => (
            <li key={item.slug} className="flex gap-4 py-4">
              {item.image ? (
                <img
                  src={item.image}
                  alt=""
                  className="size-16 shrink-0 rounded-xl object-cover ring-1 ring-border"
                  loading="lazy"
                />
              ) : (
                <div className="size-16 shrink-0 rounded-xl bg-muted" aria-hidden />
              )}
              <div className="flex flex-1 items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{item.name}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">Qty {item.qty}</p>
                </div>
                <p className="text-sm font-medium">{formatINR(item.lineTotal)}</p>
              </div>
            </li>
          ))}
        </ul>
        <dl className="mt-6 space-y-2 border-t border-border/60 pt-6 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Subtotal</dt>
            <dd>{formatINR(order.subtotal)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Shipping</dt>
            <dd>{order.shipping === 0 ? "Free" : formatINR(order.shipping)}</dd>
          </div>
          <div className="flex justify-between border-t border-border/60 pt-3 text-base font-semibold">
            <dt>Total</dt>
            <dd>{formatINR(order.total)}</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}