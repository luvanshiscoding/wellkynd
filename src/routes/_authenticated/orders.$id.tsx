import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowLeft, Check, Circle, MapPin, XCircle } from "lucide-react";
import { cancelMyOrder, getMyOrder, formatOrderNumber, type UserOrder } from "@/lib/user-orders.functions";
import { products } from "@/lib/products";

export const Route = createFileRoute("/_authenticated/orders/$id")({
  head: ({ params }) => ({
    meta: [
      { title: `Order ${params.id} — Punita Tandon` },
      { name: "description", content: "Track this Punita Tandon Apothecary order — items, payment details, and shipping status." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: OrderDetailPage,
  notFoundComponent: OrderNotFound,
});

function formatINR(paise: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(paise);
}
function formatDateTime(ts: string | number) {
  return new Date(ts).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}
function formatDate(d: Date) { return d.toLocaleDateString("en-IN", { dateStyle: "medium" }); }

type StageKey = "paid" | "packed" | "shipped" | "delivered" | "refunded" | "cancelled";
const STAGE_META: Record<StageKey, { label: string; description: string }> = {
  paid: { label: "Order placed", description: "We've received your order and payment is confirmed." },
  packed: { label: "Packed", description: "Your apothecary items are hand-packed." },
  shipped: { label: "Shipped", description: "Handed to the courier partner." },
  delivered: { label: "Delivered", description: "Enjoy your ritual." },
  refunded: { label: "Refunded", description: "Your payment has been refunded." },
  cancelled: { label: "Cancelled", description: "This order was cancelled." },
};
const HAPPY_PATH: StageKey[] = ["paid", "packed", "shipped", "delivered"];
function stageMeta(k: string) {
  return STAGE_META[k as StageKey] ?? { label: k, description: "" };
}
const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  paid: { label: "Order placed", className: "bg-primary/10 text-primary" },
  packed: { label: "Packed", className: "bg-amber-500/10 text-amber-700 dark:text-amber-300" },
  shipped: { label: "Shipped", className: "bg-blue-500/10 text-blue-700 dark:text-blue-300" },
  delivered: { label: "Delivered", className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" },
  refunded: { label: "Refunded", className: "bg-muted text-muted-foreground" },
  cancelled: { label: "Cancelled", className: "bg-destructive/10 text-destructive" },
};

function OrderNotFound() {
  return (
    <div className="mx-auto max-w-xl px-6 py-24 text-center">
      <h1 className="text-2xl font-medium tracking-tight">Order not found</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        We couldn't find that order on your account.
      </p>
      <Link to="/orders" className="mt-6 inline-flex rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground">Back to my orders</Link>
    </div>
  );
}

function OrderDetailPage() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: ["my", "order", id],
    queryFn: () => getMyOrder({ data: { ref: id } }),
  });
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const cancel = useMutation({
    mutationFn: (orderId: string) => cancelMyOrder({ data: { id: orderId } }),
    onSuccess: () => {
      setConfirmingCancel(false);
      qc.invalidateQueries({ queryKey: ["my", "order", id] });
      qc.invalidateQueries({ queryKey: ["my", "orders"] });
    },
  });

  if (isLoading) return <div className="mx-auto max-w-3xl px-6 py-24 text-center text-sm text-muted-foreground">Loading order…</div>;
  if (error) return <div className="mx-auto max-w-3xl px-6 py-24 text-center text-sm text-destructive">{(error as Error).message}</div>;
  const order = data?.order as UserOrder | null | undefined;
  if (!order) return <OrderNotFound />;

  const isCancelled = order.status === "cancelled";
  const isRefunded = order.status === "refunded";
  const canCancel = order.status === "paid" || order.status === "packed";
  const badge = STATUS_BADGE[order.status] ?? { label: order.status, className: "bg-primary/10 text-primary" };
  const eta = new Date(new Date(order.created_at).getTime() + 6 * 24 * 60 * 60 * 1000);
  const addr = order.address ?? null;

  // Build timeline: reached statuses (from history, timestamped) + expected upcoming happy-path steps.
  const history = (order.status_history ?? []).slice().sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
  const reachedAt = new Map<string, string>();
  for (const h of history) if (!reachedAt.has(h.status)) reachedAt.set(h.status, h.at);
  const terminated = isCancelled || isRefunded;
  const upcoming = terminated
    ? []
    : HAPPY_PATH.filter((k) => !reachedAt.has(k) && HAPPY_PATH.indexOf(k) > HAPPY_PATH.indexOf(order.status as StageKey));

  const enrichedItems = (order.items ?? []).map((it) => {
    const p = products.find((x) => x.slug === it.slug);
    return {
      slug: it.slug,
      qty: it.qty,
      name: p?.name ?? it.slug,
      image: p?.image,
      price: p?.price ?? 0,
      lineTotal: (p?.price ?? 0) * it.qty,
    };
  });

  return (
    <div className="mx-auto max-w-4xl px-6 py-16">
      <Link to="/orders" className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> All orders
      </Link>

      <div className="mt-6 rounded-3xl bg-card p-6 ring-1 ring-border/60 md:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-medium tracking-tight md:text-3xl">Order details</h1>
            <p className="mt-1 text-xs text-muted-foreground">Placed {formatDateTime(order.created_at)}</p>
          </div>
          <div className="text-right">
            <span className={"inline-flex rounded-full px-3 py-1 text-xs font-semibold " + badge.className}>{badge.label}</span>
            {!isCancelled && !isRefunded ? (
              <p className="mt-2 text-xs text-muted-foreground">Estimated delivery: <span className="font-medium text-foreground">{formatDate(eta)}</span></p>
            ) : null}
          </div>
        </div>

        <dl className="mt-6 grid gap-4 border-t border-border/60 pt-6 text-sm sm:grid-cols-2">
          <div><dt className="text-xs uppercase tracking-wide text-muted-foreground">Order number</dt><dd className="mt-1 font-mono text-sm">{formatOrderNumber(order.order_number)}</dd></div>
          <div><dt className="text-xs uppercase tracking-wide text-muted-foreground">Payment ID</dt><dd className="mt-1 font-mono text-sm break-all">{order.razorpay_payment_id}</dd></div>
        </dl>
      </div>

      <section className="mt-8 rounded-3xl bg-card p-6 ring-1 ring-border/60 md:p-8">
        <div className="flex items-center gap-2">
          <MapPin className="size-5 text-muted-foreground" aria-hidden />
          <h2 className="text-lg font-medium tracking-tight">Shipping address</h2>
        </div>
        {addr ? (
          <div className="mt-4 text-sm">
            <p className="font-medium">{addr.full_name ?? "—"}</p>
            {addr.phone ? <p className="mt-0.5 text-muted-foreground">{addr.phone}</p> : null}
            <div className="mt-2 space-y-0.5 text-foreground/90">
              {addr.line1 ? <p>{addr.line1}</p> : null}
              {addr.line2 ? <p>{addr.line2}</p> : null}
              <p>
                {[addr.city, addr.state, addr.postal_code].filter(Boolean).join(", ")}
              </p>
              {addr.country ? <p>{addr.country}</p> : null}
            </div>
          </div>
        ) : (
          <p className="mt-4 text-sm text-muted-foreground">No address on file.</p>
        )}
      </section>

      <section className="mt-8 rounded-3xl bg-card p-6 ring-1 ring-border/60 md:p-8">
        <h2 className="text-lg font-medium tracking-tight">Tracking</h2>
        <ol className="mt-6 space-y-6">
          {history.map((h, idx) => {
            const meta = stageMeta(h.status);
            const isTerminal = h.status === "cancelled" || h.status === "refunded";
            const isLast = idx === history.length - 1 && upcoming.length === 0;
            return (
              <li key={idx + h.status} className="flex gap-4">
                <div className="flex flex-col items-center">
                  <span className={"flex size-8 shrink-0 items-center justify-center rounded-full ring-1 " + (isTerminal ? "bg-destructive text-destructive-foreground ring-destructive" : "bg-primary text-primary-foreground ring-primary")}>
                    {isTerminal ? <XCircle className="size-4" aria-hidden /> : <Check className="size-4" aria-hidden />}
                  </span>
                  {!isLast ? <span className={"mt-1 w-px flex-1 " + (isTerminal ? "bg-border" : "bg-primary/60")} aria-hidden /> : null}
                </div>
                <div className="pb-2">
                  <p className={"text-sm font-medium " + (isTerminal ? "text-destructive" : "text-foreground")}>{meta.label}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{meta.description}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{formatDateTime(h.at)}</p>
                </div>
              </li>
            );
          })}
          {upcoming.map((k, idx) => {
            const meta = stageMeta(k);
            const isLast = idx === upcoming.length - 1;
            const expectedAt = new Date(new Date(order.created_at).getTime() + (HAPPY_PATH.indexOf(k) * 2 + 1) * 24 * 60 * 60 * 1000);
            return (
              <li key={"up-" + k} className="flex gap-4">
                <div className="flex flex-col items-center">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-background text-muted-foreground ring-1 ring-border">
                    <Circle className="size-3" aria-hidden />
                  </span>
                  {!isLast ? <span className="mt-1 w-px flex-1 bg-border" aria-hidden /> : null}
                </div>
                <div className="pb-2">
                  <p className="text-sm font-medium text-muted-foreground">{meta.label}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{meta.description}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">Expected {formatDate(expectedAt)}</p>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="mt-8 rounded-3xl bg-card p-6 ring-1 ring-border/60 md:p-8">
        <h2 className="text-lg font-medium tracking-tight">Items</h2>
        <ul className="mt-4 divide-y divide-border">
          {enrichedItems.map((item) => (
            <li key={item.slug} className="flex gap-4 py-4">
              {item.image ? <img src={item.image} alt="" className="size-16 shrink-0 rounded-xl object-cover ring-1 ring-border" loading="lazy" /> : <div className="size-16 shrink-0 rounded-xl bg-muted" aria-hidden />}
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
          <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd>{formatINR(order.subtotal_inr)}</dd></div>
          <div className="flex justify-between"><dt className="text-muted-foreground">Shipping</dt><dd>{order.shipping_inr === 0 ? "Free" : formatINR(order.shipping_inr)}</dd></div>
          <div className="flex justify-between border-t border-border/60 pt-3 text-base font-semibold"><dt>Total</dt><dd>{formatINR(order.total_inr)}</dd></div>
        </dl>
      </section>

      {canCancel ? (
        <section className="mt-8 rounded-3xl bg-card p-6 ring-1 ring-border/60 md:p-8">
          <h2 className="text-lg font-medium tracking-tight">Need to cancel?</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            You can cancel this order until it's handed to the courier. Once shipped, cancellation isn't available — you'll need to request a return after delivery.
          </p>
          {cancel.error ? (
            <p className="mt-3 text-sm text-destructive">{(cancel.error as Error).message}</p>
          ) : null}
          {!confirmingCancel ? (
            <button
              type="button"
              onClick={() => setConfirmingCancel(true)}
              className="mt-4 inline-flex rounded-full border border-destructive/50 px-5 py-2.5 text-sm font-semibold text-destructive transition-colors hover:bg-destructive/10"
            >
              Request cancellation
            </button>
          ) : (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <p className="text-sm font-medium">Cancel this order?</p>
              <button
                type="button"
                disabled={cancel.isPending}
                onClick={() => cancel.mutate(order.id)}
                className="inline-flex rounded-full bg-destructive px-5 py-2.5 text-sm font-semibold text-destructive-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {cancel.isPending ? "Cancelling…" : "Yes, cancel"}
              </button>
              <button
                type="button"
                disabled={cancel.isPending}
                onClick={() => setConfirmingCancel(false)}
                className="inline-flex rounded-full border border-border px-5 py-2.5 text-sm font-semibold hover:bg-muted"
              >
                Keep order
              </button>
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}