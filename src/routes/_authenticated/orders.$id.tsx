import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ChangeEvent } from "react";
import { ArrowLeft, Check, Circle, ClipboardCheck, Copy, MapPin, X, XCircle } from "lucide-react";
import { cancelMyOrder, getMyOrder, formatOrderNumber, type UserOrder } from "@/lib/user-orders.functions";
import { products } from "@/lib/products";
import { prepareAttachments, MAX_ATTACHMENTS, ACCEPT_ATTR, type AttachmentError } from "@/lib/cancellation-attachments";

export const Route = createFileRoute("/_authenticated/orders/$id")({
  ssr: false,
  head: ({ params }) => ({
    meta: [
      { title: "Order details — Wellkynd" },
      { name: "description", content: "Track this Wellkynd order — items, payment details, and shipping status." },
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

type StageKey =
  | "paid" | "packed" | "shipped" | "delivered"
  | "cancellation_requested" | "refund_initiated" | "refunded" | "cancelled";
const STAGE_META: Record<StageKey, { label: string; description: string }> = {
  paid: { label: "Order placed", description: "We've received your order and payment is confirmed." },
  packed: { label: "Packed", description: "Your items are carefully packed." },
  shipped: { label: "Shipped", description: "Handed to the courier partner." },
  delivered: { label: "Delivered", description: "Start feeling better." },
  cancellation_requested: { label: "Cancellation requested", description: "We're reviewing your request." },
  refund_initiated: { label: "Refund in progress", description: "Your refund is on its way back to you." },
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
  cancellation_requested: { label: "Cancellation requested", className: "bg-amber-500/10 text-amber-700 dark:text-amber-300" },
  refund_initiated: { label: "Refund in progress", className: "bg-blue-500/10 text-blue-700 dark:text-blue-300" },
  refunded: { label: "Refunded", className: "bg-muted text-muted-foreground" },
  cancelled: { label: "Cancelled", className: "bg-destructive/10 text-destructive" },
};

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard.writeText(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      aria-label={`Copy ${label}`}
    >
      {copied ? <ClipboardCheck className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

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
  const [cancelReason, setCancelReason] = useState("");
  const [attachments, setAttachments] = useState<string[]>([]);
  const [attachError, setAttachError] = useState<string | null>(null);
  const [processingFiles, setProcessingFiles] = useState(false);
  const reasonValid = cancelReason.trim().length >= 10;
  const cancel = useMutation({
    mutationFn: (orderId: string) =>
      cancelMyOrder({
        data: { id: orderId, reason: cancelReason.trim(), attachments },
      }),
    onSuccess: () => {
      setConfirmingCancel(false);
      setAttachments([]);
      qc.invalidateQueries({ queryKey: ["my", "order", id] });
      qc.invalidateQueries({ queryKey: ["my", "orders"] });
    },
  });

  async function onPickFiles(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;
    setAttachError(null);
    setProcessingFiles(true);
    const { images, errors } = await prepareAttachments(files, attachments.length);
    setAttachments((prev) => [...prev, ...images].slice(0, MAX_ATTACHMENTS));
    setAttachError(errors.length ? errors.map((x: AttachmentError) => `${x.file}: ${x.message}`).join(" ") : null);
    setProcessingFiles(false);
  }


  if (isLoading) return <div className="mx-auto max-w-3xl px-6 py-24 text-center text-sm text-muted-foreground">Loading order…</div>;
  if (error) return <div className="mx-auto max-w-3xl px-6 py-24 text-center text-sm text-destructive">{(error as Error).message}</div>;
  const order = data?.order as UserOrder | null | undefined;
  if (!order) return <OrderNotFound />;

  const isCancelled = order.status === "cancelled";
  const isRefunded = order.status === "refunded";
  const isRefundInProgress = order.status === "refund_initiated";
  const cancellationPending = order.status === "cancellation_requested";
  const canCancel = order.status === "paid" || order.status === "packed";
  const badge = STATUS_BADGE[order.status] ?? { label: order.status, className: "bg-primary/10 text-primary" };
  const eta = new Date(new Date(order.created_at).getTime() + 6 * 24 * 60 * 60 * 1000);
  const addr = order.address ?? null;

  // Build a unified 4-stage timeline. Reached stages come from history (timestamped),
  // upcoming stages are shown greyed-out with an expected date.
  const history = (order.status_history ?? []).slice().sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
  const reachedAt = new Map<string, string>();
  for (const h of history) if (!reachedAt.has(h.status)) reachedAt.set(h.status, h.at);
  const terminated = isCancelled || isRefunded || isRefundInProgress;
  const currentIdx = HAPPY_PATH.indexOf(order.status as StageKey);
  const timeline = HAPPY_PATH.map((k, i) => {
    const at = reachedAt.get(k);
    const completed = !terminated && (at !== undefined || (currentIdx >= 0 && i <= currentIdx));
    const expectedAt = new Date(new Date(order.created_at).getTime() + (i * 2) * 24 * 60 * 60 * 1000);
    return { key: k, completed, at, expectedAt };
  });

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
        <div className="flex flex-col items-center text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <Check className="size-6" aria-hidden />
          </span>
          <h1 className="mt-4 text-2xl font-medium tracking-tight md:text-3xl">Order confirmed</h1>
          <p className="mt-1 text-sm text-muted-foreground">Placed {formatDateTime(order.created_at)}</p>
          <span className={"mt-4 inline-flex rounded-full px-3 py-1 text-xs font-semibold " + badge.className}>{badge.label}</span>
          {!isCancelled && !isRefunded ? (
            <p className="mt-2 text-xs text-muted-foreground">Estimated delivery: <span className="font-medium text-foreground">{formatDate(eta)}</span></p>
          ) : null}
        </div>

        <div className="mt-8 rounded-2xl bg-muted/40 p-5">
          <div className="flex items-center justify-between gap-4">
            <span className="text-sm text-muted-foreground">Order number</span>
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-foreground">{formatOrderNumber(order.order_number)}</span>
              <CopyButton value={formatOrderNumber(order.order_number)} label="order number" />
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between gap-4 border-t border-border/50 pt-3">
            <span className="text-sm text-muted-foreground">Payment ID</span>
            <div className="flex items-center gap-2">
              <span className="break-all text-sm font-medium text-foreground">{order.razorpay_payment_id}</span>
              <CopyButton value={order.razorpay_payment_id} label="payment ID" />
            </div>
          </div>
        </div>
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
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-lg font-medium tracking-tight">Tracking</h2>
          {!terminated ? (
            <p className="text-xs text-muted-foreground">
              Current status: <span className="font-medium text-foreground">{stageMeta(order.status).label}</span>
            </p>
          ) : null}
        </div>

        {terminated ? (
          <div className="mt-6 flex items-start gap-4 rounded-2xl bg-destructive/5 p-4 ring-1 ring-destructive/20">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-destructive text-destructive-foreground">
              <XCircle className="size-4" aria-hidden />
            </span>
            <div>
              <p className="text-sm font-medium text-destructive">{stageMeta(order.status).label}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{stageMeta(order.status).description}</p>
              {reachedAt.get(order.status) ? (
                <p className="mt-0.5 text-xs text-muted-foreground">{formatDateTime(reachedAt.get(order.status)!)}</p>
              ) : null}
            </div>
          </div>
        ) : null}

        <ol className={"mt-6 space-y-6 " + (terminated ? "opacity-60" : "")}>
          {timeline.map((stage, idx) => {
            const meta = stageMeta(stage.key);
            const isLast = idx === timeline.length - 1;
            const nextCompleted = idx < timeline.length - 1 && timeline[idx + 1].completed;
            return (
              <li key={stage.key} className="flex gap-4">
                <div className="flex flex-col items-center">
                  <span
                    className={
                      "flex size-8 shrink-0 items-center justify-center rounded-full ring-1 transition-colors " +
                      (stage.completed
                        ? "bg-emerald-500 text-white ring-emerald-500"
                        : "bg-muted text-muted-foreground ring-border")
                    }
                    aria-label={stage.completed ? "Completed" : "Pending"}
                  >
                    {stage.completed ? <Check className="size-4" aria-hidden /> : <Circle className="size-3" aria-hidden />}
                  </span>
                  {!isLast ? (
                    <span
                      className={"mt-1 w-px flex-1 " + (nextCompleted ? "bg-emerald-500/60" : "bg-border")}
                      aria-hidden
                    />
                  ) : null}
                </div>
                <div className="pb-2">
                  <p className={"text-sm font-medium " + (stage.completed ? "text-foreground" : "text-muted-foreground")}>
                    {meta.label}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{meta.description}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {stage.at
                      ? formatDateTime(stage.at)
                      : terminated
                        ? "—"
                        : `Expected ${formatDate(stage.expectedAt)}`}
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

      {cancellationPending ? (
        <section className="mt-8 rounded-3xl bg-amber-500/5 p-6 ring-1 ring-amber-500/30 md:p-8">
          <h2 className="text-lg font-medium tracking-tight">Cancellation requested</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            We've received your request and our team is reviewing it. Once approved, your refund is sent back to
            the original payment method and this page updates automatically.
          </p>
        </section>
      ) : null}

      {isRefundInProgress ? (
        <section className="mt-8 rounded-3xl bg-card p-6 ring-1 ring-border/60 md:p-8">
          <h2 className="text-lg font-medium tracking-tight">Refund in progress</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Your refund has been approved and sent to your bank. It usually lands within 5–7 working days.
          </p>
        </section>
      ) : null}

      {canCancel ? (
        <section className="mt-8 rounded-3xl bg-card p-6 ring-1 ring-border/60 md:p-8">
          <h2 className="text-lg font-medium tracking-tight">Need to cancel?</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            You can request a cancellation until this order is handed to the courier. Once we approve it, your money
            is refunded to the original payment method.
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
            <div className="mt-4 space-y-3">
              <p className="text-sm font-medium">Cancel this order?</p>
              <label className="block text-sm font-medium">
                Reason for cancelling <span className="text-destructive">*</span>
              </label>
              <textarea
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                maxLength={500}
                rows={3}
                required
                placeholder="Tell us why you'd like to cancel (required)"
                className="w-full rounded-2xl border border-border bg-background p-3 text-sm outline-none focus:ring-2 focus:ring-primary/40"
              />
              <p className={`text-xs ${reasonValid ? "text-muted-foreground" : "text-destructive"}`}>
                {reasonValid
                  ? `${cancelReason.trim().length}/500 characters`
                  : "Please write at least 10 characters."}
              </p>

              <div className="space-y-2">
                <p className="text-sm font-medium">
                  Add photos <span className="font-normal text-muted-foreground">(optional, up to {MAX_ATTACHMENTS})</span>
                </p>
                <p className="text-xs text-muted-foreground">JPG, PNG or WebP only. Photos are resized and cleaned before upload.</p>
                {attachments.length > 0 ? (
                  <ul className="flex flex-wrap gap-3">
                    {attachments.map((src, i) => (
                      <li key={i} className="relative">
                        <img src={src} alt={`Attachment ${i + 1}`} className="size-20 rounded-xl object-cover ring-1 ring-border" />
                        <button
                          type="button"
                          aria-label={`Remove photo ${i + 1}`}
                          onClick={() => setAttachments((prev) => prev.filter((_, j) => j !== i))}
                          className="absolute -right-2 -top-2 grid size-6 place-items-center rounded-full bg-background text-muted-foreground ring-1 ring-border hover:text-destructive"
                        >
                          <X className="size-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {attachments.length < MAX_ATTACHMENTS ? (
                  <input
                    type="file"
                    accept={ACCEPT_ATTR}
                    multiple
                    onChange={onPickFiles}
                    disabled={processingFiles || cancel.isPending}
                    className="block w-full text-xs file:mr-3 file:rounded-full file:border file:border-border file:bg-muted file:px-4 file:py-2 file:text-xs file:font-semibold"
                  />
                ) : null}
                {processingFiles ? <p className="text-xs text-muted-foreground">Processing photos…</p> : null}
                {attachError ? <p className="text-xs text-destructive">{attachError}</p> : null}
              </div>

              <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={cancel.isPending || !reasonValid || processingFiles}
                onClick={() => cancel.mutate(order.id)}
                className="inline-flex rounded-full bg-destructive px-5 py-2.5 text-sm font-semibold text-destructive-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {cancel.isPending ? "Sending…" : "Send request"}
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
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}