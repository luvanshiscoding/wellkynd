import { createServerFn } from "@tanstack/react-start";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { enforceRateLimit } from "./rate-limit.server";

const cartSchema = z.object({
  items: z
    .array(
      z.object({
        slug: z.string().min(1).max(120),
        qty: z.number().int().min(1).max(50),
      }),
    )
    .min(1)
    .max(50),
  couponCode: z.string().trim().max(40).nullable().optional(),
  address: z
    .object({
      full_name: z.string().max(200),
      phone: z.string().max(30),
      line1: z.string().max(300),
      line2: z.string().max(300).nullable().optional(),
      city: z.string().max(120),
      state: z.string().max(120),
      postal_code: z.string().max(20),
      country: z.string().max(120),
    })
    .optional()
    .nullable(),
});

/**
 * Creates a Razorpay order using ONLY server-side authoritative pricing.
 * The client sends slugs + quantities; price, active state and stock all come
 * from the live database. The priced cart is persisted as a checkout intent so
 * the webhook can fulfil the order without the browser.
 */
export const createRazorpayOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => cartSchema.parse(data))
  .handler(async ({ data, context }) => {
    await enforceRateLimit("checkout_create", `user:${context.userId}`, 20, 60);

    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keyId || !keySecret) throw new Error("Payments are not configured. Please contact support.");

    const { loadAuthoritativeProducts, priceCart } = await import("./products.server");
    const catalogue = await loadAuthoritativeProducts();
    const { lines, subtotal, shipping } = priceCart(catalogue, data.items);
    if (subtotal <= 0) throw new Error("Cart is empty");

    // Coupons are re-validated here against database records. The browser can
    // send a code, never a price or a discount.
    let discount = 0;
    let couponId: string | null = null;
    let couponCode: string | null = null;
    if (data.couponCode && data.couponCode.trim()) {
      const { resolveCoupon } = await import("./coupons.functions");
      const coupon = await resolveCoupon(data.couponCode, context.userId, subtotal);
      discount = coupon.discount;
      couponId = coupon.couponId;
      couponCode = coupon.code;
    }

    const total = Math.max(0, subtotal - discount) + shipping;
    if (total <= 0) throw new Error("Order total must be greater than zero.");

    const receipt = `rcpt_${Date.now().toString(36)}`;
    const auth = "Basic " + Buffer.from(`${keyId}:${keySecret}`).toString("base64");

    const res = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: auth },
      body: JSON.stringify({
        amount: total * 100, // paise — computed entirely server-side
        currency: "INR",
        receipt,
        notes: {
          user_id: context.userId,
          items: lines.map((l) => `${l.slug}x${l.qty}`).join(","),
          coupon: couponCode ?? "",
        },
      }),
    });

    if (!res.ok) {
      console.error("Razorpay order failed", res.status);
      throw new Error("Could not start payment. Please try again.");
    }

    const order = (await res.json()) as { id: string; amount: number; currency: string };

    // Persist the server-priced intent. This is what the webhook fulfils.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error: intentErr } = await (supabaseAdmin as never as {
      from: (t: string) => {
        upsert: (v: unknown, o: unknown) => Promise<{ error: unknown }>;
      };
    })
      .from("checkout_intents")
      .upsert(
        {
          razorpay_order_id: order.id,
          user_id: context.userId,
          items: lines.map((l) => ({ slug: l.slug, qty: l.qty, price: l.price, name: l.name })),
          address: data.address ?? null,
          subtotal_inr: subtotal,
          shipping_inr: shipping,
          discount_inr: discount,
          coupon_id: couponId,
          coupon_code: couponCode,
          total_inr: total,
          customer_email: (context.claims as { email?: string } | null)?.email ?? null,
          status: "created",
        },
        { onConflict: "razorpay_order_id" },
      );
    if (intentErr) {
      console.error("checkout intent persist failed", intentErr);
      throw new Error("Could not start payment. Please try again.");
    }

    return {
      keyId,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      subtotal,
      shipping,
      discount,
      couponCode,
      total,
    };
  });

function signatureIsValid(orderId: string, paymentId: string, signature: string, secret: string) {
  const expected = createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

const confirmSchema = z.object({
  razorpay_order_id: z.string().min(1).max(200),
  razorpay_payment_id: z.string().min(1).max(200),
  razorpay_signature: z.string().min(1).max(500),
});

/**
 * Fast-path confirmation used by the browser right after Razorpay's checkout
 * closes, so the customer sees their order immediately. It is NOT the source
 * of truth — the webhook performs the same idempotent operation, and whichever
 * arrives first wins. Both call the same atomic DB function.
 */
export const confirmPaidOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => confirmSchema.parse(data))
  .handler(async ({ data, context }) => {
    await enforceRateLimit("checkout_confirm", `user:${context.userId}`, 30, 60);

    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keySecret) throw new Error("Payments are not configured.");
    if (!signatureIsValid(data.razorpay_order_id, data.razorpay_payment_id, data.razorpay_signature, keySecret)) {
      throw new Error("Invalid payment signature");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: result, error } = await (supabaseAdmin as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
    }).rpc("fulfill_paid_order", {
      _razorpay_order_id: data.razorpay_order_id,
      _razorpay_payment_id: data.razorpay_payment_id,
      _source: "client_confirm",
    });
    if (error) {
      console.error("fulfill_paid_order failed", error);
      throw new Error("We received your payment but couldn't finish the order yet. It will be completed automatically — please check your orders shortly.");
    }

    const r = (result ?? {}) as { ok?: boolean; id?: string; order_number?: number; needs_review?: boolean; error?: string };
    if (!r.ok) throw new Error("We couldn't match that payment to a checkout. Please contact support with your payment ID.");

    // Send the invoice immediately; the DB claim keeps it to exactly one email
    // even when the Razorpay webhook arrives for the same order.
    try {
      const { sendOrderDocumentEmail } = await import("./invoice-email.server");
      await sendOrderDocumentEmail(data.razorpay_order_id, "invoice");
    } catch (mailErr) {
      console.error("invoice email failed", mailErr);
    }

    return {
      ok: true,
      order: { id: r.id ?? null, order_number: r.order_number ?? null },
      needsReview: Boolean(r.needs_review),
    };
  });

/** Kept for backwards compatibility with the existing checkout UI. */
export const verifyRazorpayPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => confirmSchema.parse(data))
  .handler(async ({ data }) => {
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keySecret) throw new Error("Payments are not configured.");
    if (!signatureIsValid(data.razorpay_order_id, data.razorpay_payment_id, data.razorpay_signature, keySecret)) {
      throw new Error("Invalid payment signature");
    }
    return { verified: true, paymentId: data.razorpay_payment_id };
  });
