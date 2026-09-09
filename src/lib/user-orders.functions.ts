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

const MAX_ATTACHMENTS = 5;
const MAX_ATTACHMENT_BYTES = 900 * 1024; // per photo, after client-side re-encode

/**
 * Accepts only base64 JPEG data URLs produced by our own canvas re-encode:
 * strict prefix, strict base64 alphabet, size cap and JPEG magic bytes.
 * Anything else (SVG, HTML, scripts, oversized blobs) is rejected outright.
 */
const attachmentSchema = z
  .string()
  .max(Math.ceil((MAX_ATTACHMENT_BYTES * 4) / 3) + 64)
  .refine((v) => {
    const prefix = "data:image/jpeg;base64,";
    if (!v.startsWith(prefix)) return false;
    const b64 = v.slice(prefix.length);
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64) || b64.length % 4 !== 0) return false;
    const bytes = (b64.length / 4) * 3 - (b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0);
    if (bytes < 64 || bytes > MAX_ATTACHMENT_BYTES) return false;
    // JPEG SOI + marker: FF D8 FF  ->  "/9j/" in base64
    return b64.startsWith("/9j/");
  }, "Unsupported image. Please attach JPG, PNG or WebP photos.");

export const cancelMyOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        reason: z
          .string()
          .trim()
          .min(10, "Please tell us why you want to cancel (at least 10 characters).")
          .max(500),
        attachments: z.array(attachmentSchema).max(MAX_ATTACHMENTS).optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { data: result, error } = await (context.supabase as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
    }).rpc("request_order_cancellation", {
      _order_id: data.id,
      _reason: data.reason,
      _attachments: data.attachments ?? [],
    });
    if (error) throw new Error((error as { message?: string }).message ?? "Could not submit the request.");
    const r = (result ?? {}) as { ok?: boolean; error?: string };
    if (!r.ok) {
      if (r.error === "not_found") throw new Error("Order not found.");
      throw new Error("This order can no longer be cancelled — it has already shipped.");
    }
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