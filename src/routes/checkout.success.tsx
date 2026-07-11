import { createFileRoute, Link, useSearch } from "@tanstack/react-router";
import { CheckCircle2 } from "lucide-react";
import { z } from "zod";

const searchSchema = z.object({
  payment_id: z.string().optional(),
  order_id: z.string().optional(),
});

export const Route = createFileRoute("/checkout/success")({
  validateSearch: (s) => searchSchema.parse(s),
  head: () => ({
    meta: [
      { title: "Order confirmed — Punita Tandon" },
      {
        name: "description",
        content:
          "Thank you for your Punita Tandon Apothecary order — your confirmation and payment details, plus what to expect next as we prepare your shipment.",
      },
      { property: "og:title", content: "Order confirmed — Punita Tandon" },
      {
        property: "og:description",
        content:
          "Your order has been received. Confirmation details and next steps for your apothecary shipment.",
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
              <dd className="truncate font-mono">{order_id}</dd>
            </div>
          )}
          {payment_id && (
            <div className="mt-2 flex justify-between gap-4">
              <dt className="text-muted-foreground">Payment ID</dt>
              <dd className="truncate font-mono">{payment_id}</dd>
            </div>
          )}
        </dl>
      )}
      <div className="mt-10 flex flex-wrap justify-center gap-3">
        {order_id ? (
          <Link
            to="/orders/$id"
            params={{ id: order_id }}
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