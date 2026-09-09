import { createFileRoute, Link } from "@tanstack/react-router";
import { Clock } from "lucide-react";

export const Route = createFileRoute("/checkout/pending")({
  head: () => ({
    meta: [
      { title: "Payment pending — Wellkynd" },
      { name: "description", content: "Your payment is still being confirmed by the bank." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PendingPage,
});

function PendingPage() {
  return (
    <div className="mx-auto max-w-xl px-6 py-24 text-center">
      <div className="mx-auto grid size-14 place-items-center rounded-full bg-accent/15">
        <Clock className="size-7 text-accent" />
      </div>
      <h1 className="mt-6 text-3xl font-medium tracking-tight">Payment is being confirmed</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        Your bank hasn't finished confirming this payment yet. This usually takes a few minutes.
        You don't need to pay again — as soon as it clears, your order appears in your account and
        we email your invoice.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link
          to="/orders"
          className="rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground"
        >
          View my orders
        </Link>
        <Link to="/contact" className="rounded-full px-6 py-3 text-sm font-semibold ring-1 ring-border">
          Contact support
        </Link>
      </div>
    </div>
  );
}
