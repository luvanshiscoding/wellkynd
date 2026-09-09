import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { enforceRateLimit } from "./rate-limit.server";

const previewSchema = z.object({
  code: z.string().trim().min(1).max(40),
  items: z
    .array(z.object({ slug: z.string().min(1).max(120), qty: z.number().int().min(1).max(50) }))
    .min(1)
    .max(50),
});

export type CouponResult = {
  couponId: string;
  code: string;
  discount: number;
  description: string | null;
};

/**
 * Validates a coupon against the server-priced cart.
 * Prices come from the database, never from the browser — the returned
 * discount is a preview only; checkout re-validates before charging.
 */
export async function resolveCoupon(
  code: string,
  userId: string,
  subtotal: number,
): Promise<CouponResult> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await (supabaseAdmin as unknown as {
    rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
  }).rpc("validate_coupon", {
    _code: code.trim().toUpperCase(),
    _user_id: userId,
    _subtotal_inr: subtotal,
  });
  if (error) {
    console.error("[coupon] validate failed", error);
    throw new Error("Could not check that coupon. Please try again.");
  }
  const r = (data ?? {}) as {
    ok?: boolean;
    error?: string;
    coupon_id?: string;
    code?: string;
    discount_inr?: number;
    description?: string | null;
  };
  if (!r.ok) throw new Error(r.error ?? "This coupon code is not valid.");
  return {
    couponId: r.coupon_id!,
    code: r.code!,
    discount: Math.max(0, Math.min(subtotal, r.discount_inr ?? 0)),
    description: r.description ?? null,
  };
}

export const previewCoupon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => previewSchema.parse(data))
  .handler(async ({ data, context }) => {
    await enforceRateLimit("coupon_preview", `user:${context.userId}`, 20, 60);

    const { loadAuthoritativeProducts, priceCart } = await import("./products.server");
    const catalogue = await loadAuthoritativeProducts();
    const { subtotal, shipping } = priceCart(catalogue, data.items);

    const coupon = await resolveCoupon(data.code, context.userId, subtotal);
    return {
      code: coupon.code,
      description: coupon.description,
      discount: coupon.discount,
      subtotal,
      shipping,
      total: subtotal - coupon.discount + shipping,
    };
  });
