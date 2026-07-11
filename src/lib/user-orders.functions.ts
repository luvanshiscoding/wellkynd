import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type OrderAddress = {
  full_name?: string;
  phone?: string;
  line1?: string;
  line2?: string | null;
  city?: string;
  state?: string;
  postal_code?: string;
  country?: string;
};

export type UserOrder = {
  id: string;
  order_number: number;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  status: string;
  subtotal_inr: number;
  shipping_inr: number;
  total_inr: number;
  currency: string;
  items: { slug: string; qty: number }[];
  address: OrderAddress | null;
  status_history: { status: string; at: string }[];
  created_at: string;
  updated_at: string;
};

const COLS =
  "id, order_number, razorpay_order_id, razorpay_payment_id, status, subtotal_inr, shipping_inr, total_inr, currency, items, address, status_history, created_at, updated_at";

export const listMyOrders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("orders")
      .select(COLS)
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    return { orders: (data ?? []) as UserOrder[] };
  });

export const getMyOrder = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ ref: z.string().min(1).max(200) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    // ref may be the DB uuid or the razorpay_order_id
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.ref);
    const query = context.supabase
      .from("orders")
      .select(COLS)
      .eq("user_id", context.userId)
      .limit(1);
    const { data: rows, error } = await (isUuid
      ? query.eq("id", data.ref)
      : query.eq("razorpay_order_id", data.ref));
    if (error) throw new Error(error.message);
    const order = (rows ?? [])[0] as UserOrder | undefined;
    return { order: order ?? null };
  });

export const cancelMyOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ id: z.string().uuid() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    // Ensure order belongs to caller and is still cancellable
    const { data: rows, error: readErr } = await context.supabase
      .from("orders")
      .select("id, status, user_id")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .limit(1);
    if (readErr) throw new Error(readErr.message);
    const order = (rows ?? [])[0];
    if (!order) throw new Error("Order not found.");
    if (!["paid", "packed"].includes(order.status)) {
      throw new Error("This order can no longer be cancelled — it has already shipped.");
    }
    // Users can't UPDATE via RLS; use admin client for the status change only.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("orders")
      .update({ status: "cancelled" })
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export function formatOrderNumber(n: number | null | undefined): string {
  if (!n && n !== 0) return "#—";
  return "Order #" + String(n).padStart(4, "0");
}

export function formatPaymentReference(id: string | null | undefined): string {
  if (!id) return "Payment confirmed";
  const clean = id.replace(/^pay_/i, "").trim();
  const tail = clean.slice(-6).toUpperCase();
  return tail ? `Payment ref ${tail}` : "Payment confirmed";
}

export function formatGatewayOrderReference(id: string | null | undefined): string {
  if (!id) return "Order confirmed";
  const clean = id.replace(/^order_/i, "").trim();
  const tail = clean.slice(-6).toUpperCase();
  return tail ? `Order ref ${tail}` : "Order confirmed";
}