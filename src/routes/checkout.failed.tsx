import { createFileRoute, Link } from "@tanstack/react-router";
import { XCircle } from "lucide-react";
import { z } from "zod";

const searchSchema = z.object({
  reason: z.string().max(300).optional(),
  payment_id: z.string().max(200).optional(),
});

export const Route = createFileRoute("/checkout/failed")({
  validateSearch: (search: Record<string, unknown>) => searchSchema.parse(search),
  head: () => ({
    meta: [
      { title: "Payment failed — Wellkynd" },
      { name: "description", content: "Your payment could not be completed." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: FailedPage,
});

function FailedPage() {
  const { reason, payment_id: paymentId } = Route.useSearch();
  return (
    <div className="mx-auto max-w-xl px-6 py-24 text-center">
      <div className="mx-auto grid size-14 place-items-center rounded-full bg-destructive/10">
        <XCircle className="size-7 text-destructive" />
      </div>
      <h1 className="mt-6 text-3xl font-medium tracking-tight">Payment didn't go through</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        {reason || "Your payment was not completed, so no order was created."} Your cart is still
        saved — you can try again with the same or a different payment method.
      </p>
      {paymentId ? (
        <p className="mt-3 rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
          Reference: {paymentId}
        </p>
      ) : null}
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link
          to="/checkout"
          className="rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground"
        >
          Try again
        </Link>
        <Link to="/contact" className="rounded-full px-6 py-3 text-sm font-semibold ring-1 ring-border">
          Contact support
        </Link>
      </div>
    </div>
  );
}
