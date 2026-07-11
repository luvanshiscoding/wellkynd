import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Minus, Plus, Trash2 } from "lucide-react";
import { useCart } from "@/lib/cart";
import { formatINR } from "@/lib/products";
import { createRazorpayOrder, verifyRazorpayPayment } from "@/lib/razorpay.functions";
import { RAZORPAY_KEY_ID } from "@/lib/razorpay-config";
import { buildOrderLines, saveOrder } from "@/lib/orders";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

export const Route = createFileRoute("/cart")({
  head: () => ({
    meta: [
      { title: "Your Cart — Punita Tandon" },
      {
        name: "description",
        content:
          "Review your Punita Tandon Apothecary picks before checkout — adjust quantities, apply gut-health rituals, and complete your order securely.",
      },
      { property: "og:title", content: "Your Cart — Punita Tandon" },
      {
        property: "og:description",
        content:
          "Your apothecary cart: review selected supplements and rituals before completing checkout.",
      },
      { property: "og:url", content: "https://thrive-wares.lovable.app/cart" },
      { name: "robots", content: "noindex" },
    ],
    links: [{ rel: "canonical", href: "https://thrive-wares.lovable.app/cart" }],
  }),
  component: CartPage,
});

function CartPage() {
  const { detailedItems, items, subtotal, setQty, remove, count, clear } = useCart();
  const createOrder = useServerFn(createRazorpayOrder);
  const verifyPayment = useServerFn(verifyRazorpayPayment);
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shipping = subtotal >= 1500 || subtotal === 0 ? 0 : 99;
  const total = subtotal + shipping;

  async function handleCheckout() {
    if (count === 0 || loading) return;
    setError(null);
    setLoading(true);
    try {
      if (typeof window === "undefined" || !window.Razorpay) {
        // Give the script a moment to load if user was fast
        await new Promise((r) => setTimeout(r, 400));
      }
      if (!window.Razorpay) throw new Error("Payment SDK failed to load. Please refresh and try again.");

      const order = await createOrder({ data: { items } });

      const rz = new window.Razorpay({
        key: RAZORPAY_KEY_ID,
        amount: order.amount,
        currency: order.currency,
        order_id: order.orderId,
        name: "Punita Tandon",
        description: "Gut Health Apothecary",
        theme: { color: "#3d2f1f" },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            await verifyPayment({ data: response });
            try {
              saveOrder({
                orderId: response.razorpay_order_id,
                paymentId: response.razorpay_payment_id,
                createdAt: Date.now(),
                subtotal: order.subtotal,
                shipping: order.shipping,
                total: order.total,
                items: buildOrderLines(items),
              });
            } catch (e) {
              console.warn("Failed to persist order locally", e);
            }
            clear();
            void navigate({
              to: "/checkout/success",
              search: {
                payment_id: response.razorpay_payment_id,
                order_id: response.razorpay_order_id,
              },
            });
          } catch (err) {
            console.error(err);
            setError("Payment verification failed. If you were charged, please contact us.");
          }
        },
        modal: {
          ondismiss: () => setLoading(false),
        },
      });
      rz.open();
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-6 py-16">
      <h1 className="mb-10 text-3xl font-medium tracking-tight md:text-4xl">Your cart</h1>

      {count === 0 ? (
        <div className="rounded-3xl bg-card p-12 text-center ring-1 ring-border/60">
          <p className="text-base text-muted-foreground">Your cart is empty.</p>
          <Link
            to="/shop"
            className="mt-6 inline-flex rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground"
          >
            Shop the collection
          </Link>
        </div>
      ) : (
        <div className="grid gap-10 lg:grid-cols-[1fr_360px]">
          <ul className="divide-y divide-border">
            {detailedItems.map(({ product, qty, lineTotal }) => (
              <li key={product.slug} className="flex gap-4 py-6">
                <Link
                  to="/products/$slug"
                  params={{ slug: product.slug }}
                  className="shrink-0"
                >
                  <img
                    src={product.image}
                    alt={product.name}
                    width={120}
                    height={150}
                    className="size-24 rounded-xl object-cover ring-1 ring-border/60"
                  />
                </Link>
                <div className="flex flex-1 flex-col justify-between">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <Link
                        to="/products/$slug"
                        params={{ slug: product.slug }}
                        className="font-medium hover:text-primary"
                      >
                        {product.name}
                      </Link>
                      <p className="text-xs text-muted-foreground">{product.tagline}</p>
                    </div>
                    <p className="font-semibold">{formatINR(lineTotal)}</p>
                  </div>
                  <div className="mt-3 flex items-center justify-between">
                    <div className="inline-flex items-center rounded-full bg-background ring-1 ring-border">
                      <button
                        type="button"
                        onClick={() => setQty(product.slug, qty - 1)}
                        className="grid size-8 place-items-center rounded-full hover:bg-muted"
                        aria-label="Decrease"
                      >
                        <Minus className="size-3.5" />
                      </button>
                      <span className="w-7 text-center text-sm">{qty}</span>
                      <button
                        type="button"
                        onClick={() => setQty(product.slug, qty + 1)}
                        className="grid size-8 place-items-center rounded-full hover:bg-muted"
                        aria-label="Increase"
                      >
                        <Plus className="size-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => remove(product.slug)}
                      className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="size-3.5" /> Remove
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>

          <aside className="h-fit rounded-3xl bg-card p-6 ring-1 ring-border/60">
            <h2 className="text-lg font-medium">Order summary</h2>
            <dl className="mt-6 space-y-3 text-sm">
              <Row label="Subtotal" value={formatINR(subtotal)} />
              <Row
                label="Shipping"
                value={shipping === 0 ? "Free" : formatINR(shipping)}
              />
              <div className="border-t border-border pt-3">
                <Row label="Total" value={formatINR(total)} bold />
              </div>
            </dl>
            {subtotal < 1500 ? (
              <p className="mt-4 text-xs text-muted-foreground">
                Add {formatINR(1500 - subtotal)} more to get free shipping.
              </p>
            ) : null}
            {error ? (
              <p className="mt-4 rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p>
            ) : null}
            <button
              type="button"
              onClick={handleCheckout}
              disabled={loading}
              className="mt-6 inline-flex w-full items-center justify-center rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-[var(--bark)] disabled:opacity-60"
            >
              {loading ? "Processing…" : "Checkout"}
            </button>
            <p className="mt-3 text-center text-[10px] uppercase tracking-widest text-muted-foreground">
              Test mode · Secured by Razorpay
            </p>
          </aside>
        </div>
      )}
    </div>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <dt className={bold ? "font-semibold" : "text-muted-foreground"}>{label}</dt>
      <dd className={bold ? "font-semibold" : ""}>{value}</dd>
    </div>
  );
}