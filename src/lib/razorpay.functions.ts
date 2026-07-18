import { createServerFn } from "@tanstack/react-start";
import { createHmac, timingSafeEqual } from "node:crypto";
import { products } from "./products";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type CartLine = { slug: string; qty: number };

function computeAmountPaise(items: CartLine[]): { subtotal: number; shipping: number; total: number } {
  let subtotal = 0;
  for (const line of items) {
    const p = products.find((x) => x.slug === line.slug);
    if (!p) continue;
    const qty = Math.max(1, Math.min(50, Math.floor(line.qty)));
    subtotal += p.price * qty;
  }
  const shipping = subtotal >= 1500 || subtotal === 0 ? 0 : 99;
  const total = subtotal + shipping;
  return { subtotal, shipping, total };
}

export const createRazorpayOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { items: CartLine[] }) => {
    if (!data || !Array.isArray(data.items)) throw new Error("Invalid cart");
    const items = data.items.slice(0, 50).map((i) => ({
      slug: String(i.slug).slice(0, 120),
      qty: Math.max(1, Math.min(50, Math.floor(Number(i.qty) || 0))),
    }));
    return { items };
  })
  .handler(async ({ data }) => {
    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keyId || !keySecret) throw new Error("Razorpay keys not configured");

    const { subtotal, shipping, total } = computeAmountPaise(data.items);
    if (total <= 0) throw new Error("Cart is empty");

    const receipt = `rcpt_${Date.now().toString(36)}`;
    const auth = "Basic " + Buffer.from(`${keyId}:${keySecret}`).toString("base64");

    const res = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: auth },
      body: JSON.stringify({
        amount: total * 100, // paise
        currency: "INR",
        receipt,
        notes: {
          subtotal: String(subtotal),
          shipping: String(shipping),
          items: data.items.map((i) => `${i.slug}x${i.qty}`).join(","),
        },
      }),
    });

    if (!res.ok) {
      const text = await res.text();
      console.error("Razorpay order failed", res.status, text);
      throw new Error("Could not create order");
    }

    const order = (await res.json()) as { id: string; amount: number; currency: string };
    return {
      keyId,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      subtotal,
      shipping,
      total,
    };
  });

export const verifyRazorpayPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (data: {
      razorpay_order_id: string;
      razorpay_payment_id: string;
      razorpay_signature: string;
    }) => {
      const s = (v: unknown) => String(v ?? "").slice(0, 200);
      return {
        razorpay_order_id: s(data.razorpay_order_id),
        razorpay_payment_id: s(data.razorpay_payment_id),
        razorpay_signature: s(data.razorpay_signature),
      };
    },
  )
  .handler(async ({ data }) => {
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keySecret) throw new Error("Razorpay not configured");

    const expected = createHmac("sha256", keySecret)
      .update(`${data.razorpay_order_id}|${data.razorpay_payment_id}`)
      .digest("hex");

    const a = Buffer.from(expected);
    const b = Buffer.from(data.razorpay_signature);
    const valid = a.length === b.length && timingSafeEqual(a, b);

    if (!valid) throw new Error("Invalid payment signature");
    return { verified: true, paymentId: data.razorpay_payment_id };
  });