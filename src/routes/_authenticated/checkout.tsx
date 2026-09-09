import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useCart } from "@/lib/cart";
import { formatINR } from "@/lib/products";
import { createRazorpayOrder, confirmPaidOrder } from "@/lib/razorpay.functions";
import { placeCodOrder, COD_FEE_INR, COD_MAX_ORDER_INR } from "@/lib/cod.functions";
import { previewCoupon } from "@/lib/coupons.functions";
import { buildOrderLines, saveOrder } from "@/lib/orders";
import { AddressBook } from "@/components/address-book";
import { type AddressBookEntry } from "@/lib/addresses";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

export const Route = createFileRoute("/_authenticated/checkout")({
  head: () => ({
    meta: [
      { title: "Checkout — Wellkynd" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CheckoutPage,
});

function CheckoutPage() {
  const { user } = Route.useRouteContext();
  const { detailedItems, items, subtotal, count, clear } = useCart();
  const navigate = useNavigate();
  const createOrder = useServerFn(createRazorpayOrder);
  const confirmOrder = useServerFn(confirmPaidOrder);
  const placeCod = useServerFn(placeCodOrder);
  const checkCoupon = useServerFn(previewCoupon);
  const [method, setMethod] = useState<"online" | "cod">("online");

  const [selected, setSelected] = useState<AddressBookEntry | null>(null);
  const [profileDefaults, setProfileDefaults] = useState<{ full_name: string; phone: string }>({ full_name: "", phone: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [couponInput, setCouponInput] = useState("");
  const [applied, setApplied] = useState<{ code: string; discount: number } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);

  const shipping = subtotal >= 1500 || subtotal === 0 ? 0 : 99;
  const discount = Math.min(applied?.discount ?? 0, subtotal);
  const payable = subtotal - discount + shipping;
  const codEligible = payable > 0 && payable <= COD_MAX_ORDER_INR;
  const codSelected = method === "cod" && codEligible;
  const codFee = codSelected ? COD_FEE_INR : 0;
  const total = payable + codFee;

  useEffect(() => {
    if (!codEligible && method === "cod") setMethod("online");
  }, [codEligible, method]);

  // Preview only. The real discount is recalculated on the server when the
  // Razorpay order is created, so a tampered client cannot change the price.
  async function applyCoupon(e?: { preventDefault?: () => void }) {
    e?.preventDefault?.();
    const code = couponInput.trim().toUpperCase();
    if (!code || couponBusy) return;
    setCouponBusy(true);
    setCouponError(null);
    try {
      const res = await checkCoupon({ data: { code, items } });
      setApplied({ code: res.code, discount: res.discount });
    } catch (err) {
      setApplied(null);
      setCouponError(err instanceof Error ? err.message : "This coupon code is not valid.");
    } finally {
      setCouponBusy(false);
    }
  }

  useEffect(() => {
    void (async () => {
      const { data: prof } = await supabase.from("profiles").select("full_name, phone").eq("id", user.id).maybeSingle();
      setProfileDefaults({
        full_name: prof?.full_name ?? "",
        phone: prof?.phone ?? "",
      });
    })();
  }, [user.id]);

  async function handleContinue(e?: React.MouseEvent | React.FormEvent) {
    e?.preventDefault?.();
    if (count === 0 || loading) return;
    setError(null);

    if (!selected) {
      setError("Please pick or add a delivery address.");
      return;
    }

    const address = {
      full_name: selected.full_name,
      phone: selected.phone,
      line1: selected.line1,
      line2: selected.line2 ?? null,
      city: selected.city,
      state: selected.state,
      postal_code: selected.postal_code,
      country: selected.country,
    };

    if (codSelected) {
      setLoading(true);
      try {
        const placed = await placeCod({
          data: { items, couponCode: applied?.code ?? null, address },
        });
        try {
          saveOrder({
            orderId: placed.reference,
            paymentId: "",
            createdAt: Date.now(),
            subtotal: placed.subtotal,
            shipping: placed.shipping + placed.codFee,
            total: placed.total,
            items: buildOrderLines(items),
          });
        } catch (err) { console.warn(err); }
        clear();
        void navigate({ to: "/checkout/success", search: { order_id: placed.orderId } });
      } catch (err) {
        console.error(err);
        setError(err instanceof Error ? err.message : "Could not place your order.");
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    try {
      if (typeof window === "undefined" || !window.Razorpay) {
        await new Promise((r) => setTimeout(r, 400));
      }
      if (!window.Razorpay) throw new Error("Payment SDK failed to load. Please refresh and try again.");

      const order = await createOrder({
        data: {
          items,
          couponCode: applied?.code ?? null,
          address,
        },
      });

      // Keep the summary honest if the server priced the coupon differently.
      if (applied && order.discount !== applied.discount) {
        setApplied(order.couponCode ? { code: order.couponCode, discount: order.discount } : null);
      }

      const rz = new window.Razorpay({
        // Use the key ID from the same server-side key pair that created the
        // Razorpay order and will verify its signature.
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        order_id: order.orderId,
        name: "Wellkynd",
        description: "Wellkynd order",
        prefill: {
          name: selected.full_name,
          email: user.email ?? "",
          contact: selected.phone,
        },
        theme: { color: "#3d2f1f" },
        handler: async (response: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          try {
            // The server verifies the signature and creates the order from the
            // price it recorded when the payment was started.
            const confirmed = await confirmOrder({ data: response });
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
            } catch (e) { console.warn(e); }
            clear();
            void navigate({
              to: "/checkout/success",
              search: {
                payment_id: response.razorpay_payment_id,
                order_id: confirmed.order?.id ?? response.razorpay_order_id,
              },
            });
          } catch (err) {
            console.error("payment confirmation failed", err);
            // The payment may still be captured — the webhook completes the
            // order — so send the customer to the pending screen, not an error.
            setLoading(false);
            void navigate({ to: "/checkout/pending" });
          }
        },
        modal: { ondismiss: () => setLoading(false) },
      });
      const rzWithEvents = rz as unknown as {
        on?: (event: string, cb: (payload: unknown) => void) => void;
        open: () => void;
      };
      rzWithEvents.on?.("payment.failed", (payload: unknown) => {
        const err = (payload as { error?: { description?: string; metadata?: { payment_id?: string } } })?.error;
        setLoading(false);
        void navigate({
          to: "/checkout/failed",
          search: {
            reason: err?.description ?? undefined,
            payment_id: err?.metadata?.payment_id ?? undefined,
          },
        });
      });
      rz.open();
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setLoading(false);
    }
  }

  if (count === 0) {
    return (
      <div className="mx-auto max-w-xl px-6 py-24 text-center">
        <h1 className="text-2xl font-medium">Your cart is empty</h1>
        <Link to="/shop" className="mt-6 inline-flex rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground">Shop the collection</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-6 py-16">
      <h1 className="text-3xl font-medium tracking-tight md:text-4xl">Checkout</h1>
      <p className="mt-2 text-sm text-muted-foreground">Pick a saved delivery address or add a new one, then continue to secure payment.</p>

      <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_360px]">
        <div className="space-y-8">
          <section className="rounded-3xl bg-card p-6 ring-1 ring-border/60 md:p-8">
            <h2 className="text-lg font-medium">Delivery address</h2>
            <div className="mt-5">
              <AddressBook
                userId={user.id}
                defaults={profileDefaults}
                selectable
                selectedId={selected?.id ?? null}
                onSelect={(entry) => setSelected(entry)}
              />
            </div>
          </section>

          <section className="rounded-3xl bg-card p-6 ring-1 ring-border/60 md:p-8">
            <h2 className="text-lg font-medium">Payment method</h2>
            <div className="mt-5 space-y-3">
              <label className={`flex cursor-pointer items-start gap-3 rounded-2xl px-4 py-4 ring-1 transition-colors ${method === "online" ? "bg-primary/5 ring-primary/40" : "ring-border/60 hover:bg-muted/50"}`}>
                <input
                  type="radio"
                  name="payment-method"
                  value="online"
                  checked={method === "online"}
                  onChange={() => setMethod("online")}
                  className="mt-1 accent-[var(--bark,currentColor)]"
                />
                <span>
                  <span className="block text-sm font-medium">Pay online</span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    UPI, cards, net banking and wallets — secured by Razorpay.
                  </span>
                </span>
              </label>

              <label className={`flex items-start gap-3 rounded-2xl px-4 py-4 ring-1 transition-colors ${!codEligible ? "cursor-not-allowed opacity-60 ring-border/60" : method === "cod" ? "cursor-pointer bg-primary/5 ring-primary/40" : "cursor-pointer ring-border/60 hover:bg-muted/50"}`}>
                <input
                  type="radio"
                  name="payment-method"
                  value="cod"
                  checked={method === "cod"}
                  disabled={!codEligible}
                  onChange={() => setMethod("cod")}
                  className="mt-1 accent-[var(--bark,currentColor)]"
                />
                <span>
                  <span className="block text-sm font-medium">Cash on delivery</span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {codEligible
                      ? `Pay the courier when your order arrives. A ${formatINR(COD_FEE_INR)} handling fee applies.`
                      : `Available on orders up to ${formatINR(COD_MAX_ORDER_INR)}. Please pay online for this order.`}
                  </span>
                </span>
              </label>
            </div>
          </section>

          <section className="grid gap-4 sm:grid-cols-2">
            <InfoCard title="Estimated delivery" body="3–7 business days across India. You'll get tracking updates once your order ships." />
            <InfoCard title="Free shipping" body="Orders over ₹1,500 ship free. Standard shipping is ₹99." />
            <InfoCard title="Refund policy" body={<><Link to="/refund" className="underline">Full refund</Link> on unopened items within 7 days of delivery.</>} />
            <InfoCard title="Shipping details" body={<><Link to="/shipping" className="underline">Read our shipping policy</Link> for handling times & carriers.</>} />
          </section>
        </div>

        <aside className="h-fit rounded-3xl bg-card p-6 ring-1 ring-border/60">
          <h2 className="text-lg font-medium">Order summary</h2>
          <ul className="mt-4 divide-y divide-border/60">
            {detailedItems.map(({ product, qty, lineTotal }) => (
              <li key={product.slug} className="flex items-center gap-3 py-3">
                <img src={product.image} alt="" className="size-12 rounded-lg object-cover ring-1 ring-border" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{product.name}</p>
                  <p className="text-xs text-muted-foreground">Qty {qty}</p>
                </div>
                <p className="text-sm">{formatINR(lineTotal)}</p>
              </li>
            ))}
          </ul>
          <div className="mt-4 border-t border-border/60 pt-4">
            {applied ? (
              <div className="flex items-center justify-between rounded-xl bg-primary/5 px-3 py-2 text-xs">
                <span className="font-semibold text-primary">{applied.code} applied</span>
                <button
                  type="button"
                  onClick={() => {
                    setApplied(null);
                    setCouponInput("");
                    setCouponError(null);
                  }}
                  className="text-muted-foreground underline underline-offset-2"
                >
                  Remove
                </button>
              </div>
            ) : (
              <div className="flex gap-2">
                <label htmlFor="coupon" className="sr-only">
                  Coupon code
                </label>
                <input
                  id="coupon"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Coupon code"
                  maxLength={40}
                  autoCapitalize="characters"
                  className="min-w-0 flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm uppercase tracking-wider outline-none focus:ring-2 focus:ring-primary/40"
                />
                <button
                  type="button"
                  onClick={(e) => void applyCoupon(e)}
                  disabled={couponBusy || couponInput.trim().length === 0}
                  className="shrink-0 rounded-xl px-4 py-2 text-xs font-semibold ring-1 ring-border transition-colors hover:bg-muted disabled:opacity-50"
                >
                  {couponBusy ? "Checking…" : "Apply"}
                </button>
              </div>
            )}
            {couponError ? <p className="mt-2 text-xs text-destructive">{couponError}</p> : null}
          </div>
          <dl className="mt-4 space-y-2 border-t border-border/60 pt-4 text-sm">
            <Row label="Subtotal" value={formatINR(subtotal)} />
            {discount > 0 ? <Row label={`Discount (${applied?.code})`} value={`- ${formatINR(discount)}`} /> : null}
            <Row label="Shipping" value={shipping === 0 ? "Free" : formatINR(shipping)} />
            {codFee > 0 ? <Row label="Cash on delivery fee" value={formatINR(codFee)} /> : null}
            <div className="border-t border-border/60 pt-3"><Row label="Total" value={formatINR(total)} bold /></div>
          </dl>
          {selected ? (
            <p className="mt-4 rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
              Shipping to <span className="font-medium text-foreground">{selected.label || "address"}</span>: {selected.full_name}, {selected.line1}{selected.line2 ? `, ${selected.line2}` : ""}, {selected.city} {selected.postal_code}
            </p>
          ) : null}
          {error ? <p className="mt-4 rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p> : null}
          <button
            type="button"
            onClick={handleContinue}
            disabled={loading || !selected}
            className="mt-5 inline-flex w-full items-center justify-center rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-[var(--bark)] disabled:opacity-60"
          >
            {loading ? "Processing…" : codSelected ? "Place order (pay on delivery)" : "Continue to payment"}
          </button>
          <p className="mt-3 text-center text-[10px] uppercase tracking-widest text-muted-foreground">
            {codSelected ? `Pay ${formatINR(total)} to the courier on delivery` : "Secured by Razorpay"}
          </p>
        </aside>
      </div>
    </div>
  );
}

function InfoCard({ title, body }: { title: string; body: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-card p-5 ring-1 ring-border/60">
      <p className="text-xs font-semibold uppercase tracking-widest text-accent">{title}</p>
      <p className="mt-2 text-sm text-foreground/85">{body}</p>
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
