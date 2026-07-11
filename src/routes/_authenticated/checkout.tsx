import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useCart } from "@/lib/cart";
import { formatINR } from "@/lib/products";
import { createRazorpayOrder, verifyRazorpayPayment } from "@/lib/razorpay.functions";
import { RAZORPAY_KEY_ID } from "@/lib/razorpay-config";
import { buildOrderLines, saveOrder } from "@/lib/orders";
import { persistPaidOrder } from "@/lib/admin.functions";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

export const Route = createFileRoute("/_authenticated/checkout")({
  head: () => ({
    meta: [
      { title: "Checkout — Punita Tandon" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CheckoutPage,
});

type Address = {
  id?: string;
  full_name: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  postal_code: string;
  country: string;
};

const EMPTY: Address = { full_name: "", phone: "", line1: "", line2: "", city: "", state: "", postal_code: "", country: "India" };

function CheckoutPage() {
  const { user } = Route.useRouteContext();
  const { detailedItems, items, subtotal, count, clear } = useCart();
  const navigate = useNavigate();
  const createOrder = useServerFn(createRazorpayOrder);
  const verifyPayment = useServerFn(verifyRazorpayPayment);
  const persistOrder = useServerFn(persistPaidOrder);

  const [address, setAddress] = useState<Address>(EMPTY);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const shipping = subtotal >= 1500 || subtotal === 0 ? 0 : 99;
  const total = subtotal + shipping;

  useEffect(() => {
    void (async () => {
      const { data } = await supabase.from("addresses").select("*").eq("user_id", user.id).eq("is_default", true).maybeSingle();
      if (data) setAddress(data as Address);
      else {
        const { data: prof } = await supabase.from("profiles").select("full_name, phone").eq("id", user.id).maybeSingle();
        if (prof) setAddress((a) => ({ ...a, full_name: prof.full_name ?? "", phone: prof.phone ?? "" }));
      }
    })();
  }, [user.id]);

  async function handleContinue(e: React.FormEvent) {
    e.preventDefault();
    if (count === 0 || loading) return;
    setError(null);
    setLoading(true);
    try {
      const payload = { ...address, user_id: user.id, is_default: true };
      const saved = address.id
        ? await supabase.from("addresses").update(payload).eq("id", address.id)
        : await supabase.from("addresses").insert(payload);
      if (saved.error) throw new Error(saved.error.message);

      if (typeof window === "undefined" || !window.Razorpay) {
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
        prefill: {
          name: address.full_name,
          email: user.email ?? "",
          contact: address.phone,
        },
        notes: {
          address: `${address.line1}, ${address.city}, ${address.state} ${address.postal_code}`,
        },
        theme: { color: "#3d2f1f" },
        handler: async (response: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          try {
            await verifyPayment({ data: response });
            try {
              await persistOrder({
                data: {
                  razorpay_order_id: response.razorpay_order_id,
                  razorpay_payment_id: response.razorpay_payment_id,
                  items,
                  address: {
                    full_name: address.full_name,
                    phone: address.phone,
                    line1: address.line1,
                    line2: address.line2,
                    city: address.city,
                    state: address.state,
                    postal_code: address.postal_code,
                    country: address.country,
                  },
                },
              });
            } catch (e) {
              console.warn("persistPaidOrder failed", e);
            }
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
            void navigate({ to: "/checkout/success", search: { payment_id: response.razorpay_payment_id, order_id: response.razorpay_order_id } });
          } catch (err) {
            console.error(err);
            setError("Payment verification failed. If you were charged, please contact us.");
          }
        },
        modal: { ondismiss: () => setLoading(false) },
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
      <p className="mt-2 text-sm text-muted-foreground">Confirm your delivery details, then continue to secure payment.</p>

      <form onSubmit={handleContinue} className="mt-10 grid gap-10 lg:grid-cols-[1fr_360px]">
        <div className="space-y-8">
          <section className="rounded-3xl bg-card p-6 ring-1 ring-border/60 md:p-8">
            <h2 className="text-lg font-medium">Shipping address</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <Field label="Recipient name" value={address.full_name} onChange={(v) => setAddress({ ...address, full_name: v })} required />
              <Field label="Phone (for delivery)" type="tel" value={address.phone} onChange={(v) => setAddress({ ...address, phone: v })} required />
              <div className="sm:col-span-2"><Field label="Address line 1" value={address.line1} onChange={(v) => setAddress({ ...address, line1: v })} required /></div>
              <div className="sm:col-span-2"><Field label="Address line 2 (optional)" value={address.line2 ?? ""} onChange={(v) => setAddress({ ...address, line2: v })} /></div>
              <Field label="City" value={address.city} onChange={(v) => setAddress({ ...address, city: v })} required />
              <Field label="State" value={address.state} onChange={(v) => setAddress({ ...address, state: v })} required />
              <Field label="Postal code" value={address.postal_code} onChange={(v) => setAddress({ ...address, postal_code: v })} required />
              <Field label="Country" value={address.country} onChange={(v) => setAddress({ ...address, country: v })} required />
            </div>
            <p className="mt-4 text-xs text-muted-foreground">This address will be saved as your default for next time.</p>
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
          <dl className="mt-4 space-y-2 border-t border-border/60 pt-4 text-sm">
            <Row label="Subtotal" value={formatINR(subtotal)} />
            <Row label="Shipping" value={shipping === 0 ? "Free" : formatINR(shipping)} />
            <div className="border-t border-border/60 pt-3"><Row label="Total" value={formatINR(total)} bold /></div>
          </dl>
          {error ? <p className="mt-4 rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p> : null}
          <button
            type="submit"
            disabled={loading}
            className="mt-5 inline-flex w-full items-center justify-center rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-[var(--bark)] disabled:opacity-60"
          >
            {loading ? "Processing…" : "Continue to payment"}
          </button>
          <p className="mt-3 text-center text-[10px] uppercase tracking-widest text-muted-foreground">Secured by Razorpay</p>
        </aside>
      </form>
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

function Field(props: { label: string; value: string; onChange: (v: string) => void; type?: string; required?: boolean }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-xs font-medium uppercase tracking-widest text-muted-foreground">{props.label}</span>
      <input
        type={props.type ?? "text"}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        required={props.required}
        className="w-full rounded-full bg-background px-4 py-2.5 text-sm ring-1 ring-border transition-colors focus:outline-none focus:ring-2 focus:ring-primary"
      />
    </label>
  );
}