import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { enforceRateLimit } from "./rate-limit.server";

/** Cash-on-delivery handling fee, in rupees. */
export const COD_FEE_INR = 99;
/** Orders above this value must be paid online. */
export const COD_MAX_ORDER_INR = 5000;

const codSchema = z.object({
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
  address: z.object({
    full_name: z.string().max(200),
    phone: z.string().max(30),
    line1: z.string().max(300),
    line2: z.string().max(300).nullable().optional(),
    city: z.string().max(120),
    state: z.string().max(120),
    postal_code: z.string().max(20),
    country: z.string().max(120),
  }),
});

/**
 * Places a cash-on-delivery order. Pricing, coupon validation, the COD fee and
 * the order-value ceiling are all decided server-side; the browser only sends
 * slugs, quantities and an address.
 */
export const placeCodOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => codSchema.parse(data))
  .handler(async ({ data, context }) => {
    await enforceRateLimit("checkout_cod", `user:${context.userId}`, 10, 60);

    const { loadAuthoritativeProducts, priceCart } = await import("./products.server");
    const catalogue = await loadAuthoritativeProducts();
    const { lines, subtotal, shipping } = priceCart(catalogue, data.items);
    if (subtotal <= 0) throw new Error("Cart is empty");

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

    const payable = Math.max(0, subtotal - discount) + shipping;
    if (payable <= 0) throw new Error("Order total must be greater than zero.");
    if (payable > COD_MAX_ORDER_INR) {
      throw new Error(
        `Cash on delivery is available on orders up to ₹${COD_MAX_ORDER_INR.toLocaleString("en-IN")}. Please pay online for this order.`,
      );
    }

    const total = payable + COD_FEE_INR;
    const ref = `cod_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as unknown as {
      from: (t: string) => { insert: (v: unknown) => Promise<{ error: unknown }> };
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
    };

    const { error: intentErr } = await db.from("checkout_intents").insert({
      razorpay_order_id: ref,
      user_id: context.userId,
      items: lines.map((l) => ({ slug: l.slug, qty: l.qty, price: l.price, name: l.name })),
      address: data.address,
      subtotal_inr: subtotal,
      shipping_inr: shipping + COD_FEE_INR,
      discount_inr: discount,
      coupon_id: couponId,
      coupon_code: couponCode,
      total_inr: total,
      cod_fee_inr: COD_FEE_INR,
      payment_method: "cod",
      customer_email: (context.claims as { email?: string } | null)?.email ?? null,
      status: "created",
    });
    if (intentErr) {
      console.error("cod intent persist failed", intentErr);
      throw new Error("Could not place your order. Please try again.");
    }

    const { data: result, error } = await db.rpc("place_cod_order", { _ref: ref });
    if (error) {
      console.error("place_cod_order failed", error);
      throw new Error("Could not place your order. Please try again.");
    }
    const r = (result ?? {}) as {
      ok?: boolean;
      id?: string;
      order_number?: number;
      needs_review?: boolean;
      error?: string;
    };
    if (!r.ok) throw new Error("Could not place your order. Please try again.");

    try {
      const { sendOrderDocumentEmail } = await import("./invoice-email.server");
      await sendOrderDocumentEmail(ref, "invoice");
    } catch (mailErr) {
      console.error("cod confirmation email failed", mailErr);
    }

    return {
      ok: true,
      orderId: r.id ?? ref,
      reference: ref,
      subtotal,
      shipping,
      discount,
      couponCode,
      codFee: COD_FEE_INR,
      total,
      needsReview: Boolean(r.needs_review),
    };
  });
