import { createFileRoute, Link, useSearch } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react";
import { z } from "zod";
import { formatGatewayOrderReference, formatOrderNumber, formatPaymentReference, getMyOrder } from "@/lib/user-orders.functions";

const searchSchema = z.object({
  payment_id: z.string().optional(),
  order_id: z.string().optional(),
});

export const Route = createFileRoute("/checkout/success")({
  validateSearch: (s) => searchSchema.parse(s),
  head: () => ({
    meta: [
      { title: "Order confirmed — GutGood" },
      {
        name: "description",
        content:
          "Thank you for your GutGood order — your confirmation and payment details, plus what to expect next as we prepare your shipment.",
      },
      { property: "og:title", content: "Order confirmed — GutGood" },
      {
        property: "og:description",
        content:
          "Your order has been received. Confirmation details and next steps for your supplement shipment.",
      },
      { property: "og:url", content: "https://thrive-wares.lovable.app/checkout/success" },
      { name: "robots", content: "noindex" },
    ],
    links: [{ rel: "canonical", href: "https://thrive-wares.lovable.app/checkout/success" }],
  }),
  component: SuccessPage,
});

function SuccessPage() {
  const { payment_id, order_id } = useSearch({ from: "/checkout/success" });
  const orderQuery = useQuery({
    queryKey: ["my", "order", order_id],
    queryFn: () => getMyOrder({ data: { ref: order_id! } }),
    enabled: Boolean(order_id),
    retry: false,
  });
  const savedOrder = orderQuery.data?.order ?? null;
  const displayOrderNumber = savedOrder?.order_number
    ? formatOrderNumber(savedOrder.order_number)
    : formatGatewayOrderReference(order_id);
  const trackingId = savedOrder?.id ?? order_id;

  return (
    <div className="mx-auto max-w-xl px-6 py-24 text-center">
      <CheckCircle2 className="mx-auto size-14 text-primary" />
      <h1 className="mt-6 text-3xl font-medium tracking-tight">Order confirmed</h1>
      <p className="mt-3 text-muted-foreground">
        Thanks for your order. A confirmation will be sent to your email.
      </p>
      {(payment_id || order_id) && (
        <dl className="mx-auto mt-8 max-w-sm rounded-2xl bg-card p-6 text-left text-sm ring-1 ring-border/60">
          {order_id && (
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Order number</dt>
              <dd className="truncate font-medium">{displayOrderNumber}</dd>
            </div>
          )}
          {payment_id && (
            <div className="mt-2 flex justify-between gap-4">
              <dt className="text-muted-foreground">Payment</dt>
              <dd className="truncate font-medium" title={payment_id}>{formatPaymentReference(payment_id)}</dd>
            </div>
          )}
        </dl>
      )}
      <div className="mt-10 flex flex-wrap justify-center gap-3">
        {trackingId ? (
          <Link
            to="/orders/$id"
            params={{ id: trackingId }}
            className="inline-flex rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground"
          >
            Track your order
          </Link>
        ) : (
          <Link
            to="/orders"
            className="inline-flex rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground"
          >
            View my orders
          </Link>
        )}
        <Link
          to="/shop"
          className="inline-flex rounded-full border border-border px-6 py-3 text-sm font-semibold text-foreground hover:bg-muted"
        >
          Continue shopping
        </Link>
      </div>
    </div>
  );
}