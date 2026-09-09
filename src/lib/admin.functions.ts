import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { timingSafeEqual } from "node:crypto";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { enforceRateLimit } from "./rate-limit.server";

async function assertAdmin(supabase: any, userId: string) {
  const { data, error } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Forbidden");
}

// Any signed-in user can check if they are admin (used to show admin nav link)
export const isCurrentUserAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    return { admin: Boolean(data) };
  });

// Whether the one-time bootstrap has already been consumed. Signed-in only and
// leaks nothing beyond "setup is done".
export const adminExists = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { count, error } = await (supabaseAdmin as never as {
      from: (t: string) => {
        select: (c: string, o: unknown) => Promise<{ count: number | null; error: unknown }>;
      };
    })
      .from("app_bootstrap")
      .select("id", { count: "exact", head: true });
    if (error) return { exists: true };
    return { exists: (count ?? 0) > 0 };
  });

function constantTimeEquals(a: string, b: string) {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

/**
 * One-time first-admin bootstrap.
 *
 * Requires the server-only ADMIN_BOOTSTRAP_SECRET (never exposed to the
 * client) AND succeeds at most once: public.claim_first_admin inserts a single
 * primary-key row, so concurrent callers race on the database and exactly one
 * wins. Simply being the first registered user grants nothing.
 */
export const bootstrapFirstAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ secret: z.string().min(1).max(300) }).parse(data))
  .handler(async ({ data, context }) => {
    await enforceRateLimit("admin_bootstrap", `user:${context.userId}`, 5, 3600);

    const expected = process.env.ADMIN_BOOTSTRAP_SECRET;
    if (!expected || expected.length < 16) {
      throw new Error("Admin bootstrap is disabled. Set ADMIN_BOOTSTRAP_SECRET on the server first.");
    }
    if (!constantTimeEquals(data.secret, expected)) {
      throw new Error("Invalid bootstrap secret.");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: won, error } = await (supabaseAdmin as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
    }).rpc("claim_first_admin", { _user_id: context.userId });
    if (error) throw new Error("Bootstrap failed.");
    if (won !== true) throw new Error("Admin access has already been initialised. Ask an existing admin to grant you access.");
    return { ok: true };
  });

// --- Admin only ---

export const adminListOrders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("orders")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);
    return { orders: data ?? [] };
  });

export const adminUpdateOrderStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({
      id: z.string().uuid(),
      status: z.enum([
        "paid",
        "packed",
        "shipped",
        "delivered",
        "cancellation_requested",
        "refund_initiated",
        "refunded",
        "cancelled",
      ]),
    }).parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { error } = await context.supabase.from("orders").update({ status: data.status }).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/**
 * Approves a cancellation/refund: calls Razorpay's refund API for the captured
 * payment and marks the order as refund_initiated. The order only becomes
 * "refunded" when Razorpay confirms via the refund.processed webhook.
 */
export const adminRefundOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({ id: z.string().uuid(), amountInr: z.number().int().min(1).optional() })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);

    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keyId || !keySecret) throw new Error("Payments are not configured.");

    const { data: rows, error: readErr } = await (context.supabase as any)
      .from("orders")
      .select("id, razorpay_order_id, razorpay_payment_id, total_inr, status, refund_id, payment_method")
      .eq("id", data.id)
      .limit(1);
    if (readErr) throw new Error(readErr.message);
    const order = (rows ?? [])[0] as
      | { id: string; razorpay_order_id: string; razorpay_payment_id: string | null; total_inr: number; status: string; refund_id: string | null; payment_method?: string | null }
      | undefined;
    if (!order) throw new Error("Order not found.");
    if (order.refund_id) throw new Error("A refund has already been started for this order.");
    if (["refunded", "refund_initiated"].includes(order.status)) {
      throw new Error("This order is already being refunded.");
    }
    // Cash-on-delivery orders were never charged, so there is nothing to refund
    // through Razorpay — approving simply cancels them and returns the stock.
    if ((order.payment_method ?? "razorpay") === "cod") {
      const { supabaseAdmin: adminForCod } = await import("@/integrations/supabase/client.server");
      const { error: codErr } = await (adminForCod as unknown as {
        rpc: (fn: string, args: Record<string, unknown>) => Promise<{ error: unknown }>;
      }).rpc("cancel_cod_order", { _order_id: order.id });
      if (codErr) {
        console.error("cancel_cod_order failed", codErr);
        throw new Error("Could not cancel this cash-on-delivery order.");
      }
      return { ok: true, refundId: null, amountInr: 0, cod: true };
    }

    if (!order.razorpay_payment_id) throw new Error("No captured payment to refund.");

    const amountInr = Math.min(data.amountInr ?? order.total_inr, order.total_inr);
    const auth = "Basic " + Buffer.from(`${keyId}:${keySecret}`).toString("base64");
    const res = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(order.razorpay_payment_id)}/refund`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: auth,
          "X-Payment-Idempotency": `refund_${order.id}`,
        },
        body: JSON.stringify({
          amount: amountInr * 100,
          speed: "normal",
          notes: { order_id: order.id, approved_by: context.userId },
        }),
      },
    );

    const payload = (await res.json().catch(() => ({}))) as {
      id?: string;
      status?: string;
      error?: { description?: string };
    };
    if (!res.ok || !payload.id) {
      console.error("Razorpay refund failed", res.status, payload?.error?.description);
      throw new Error(payload?.error?.description ?? "Razorpay could not process this refund.");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error: rpcErr } = await (supabaseAdmin as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ error: unknown }>;
    }).rpc("apply_order_refund", {
      _razorpay_order_id: order.razorpay_order_id,
      _refund_id: payload.id,
      _refund_status: payload.status === "processed" ? "processed" : "initiated",
      _amount_inr: amountInr,
    });
    if (rpcErr) console.error("refund status write failed", rpcErr);

    return { ok: true, refundId: payload.id, amountInr };
  });

/** Declines a cancellation request and puts the order back where it was. */
export const adminDeclineCancellation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ id: z.string().uuid(), note: z.string().max(500).optional() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { data: rows, error: readErr } = await (context.supabase as any)
      .from("orders")
      .select("id, status, previous_status")
      .eq("id", data.id)
      .limit(1);
    if (readErr) throw new Error(readErr.message);
    const order = (rows ?? [])[0] as { id: string; status: string; previous_status: string | null } | undefined;
    if (!order) throw new Error("Order not found.");
    if (order.status !== "cancellation_requested") throw new Error("There's no pending request on this order.");

    const { error } = await (context.supabase as any)
      .from("orders")
      .update({
        status: order.previous_status || "paid",
        cancellation_note: data.note ?? null,
      })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });


export const adminListAdmins = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await (context.supabase as any).rpc("admin_list_admins");
    if (error) throw new Error(error.message);
    return {
      admins: ((data ?? []) as Array<{ id: string; email: string | null; full_name: string | null }>),
    };
  });

export const adminListUsersPaginated = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        q: z.string().max(200).optional().default(""),
        page: z.number().int().min(1).max(10_000).optional().default(1),
        pageSize: z.number().int().min(1).max(100).optional().default(25),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const offset = (data.page - 1) * data.pageSize;
    const term = data.q.trim();
    const { data: rows, error } = await (context.supabase as any).rpc(
      "admin_list_users_paginated",
      { _q: term.length ? term : null, _limit: data.pageSize, _offset: offset },
    );
    if (error) throw new Error(error.message);
    const list = (rows ?? []) as Array<{
      id: string;
      email: string | null;
      full_name: string | null;
      is_admin: boolean;
      created_at: string;
      total_count: number;
    }>;
    const total = list[0]?.total_count ? Number(list[0].total_count) : 0;
    return {
      users: list.map(({ total_count: _t, ...u }) => u),
      total,
      page: data.page,
      pageSize: data.pageSize,
      totalPages: Math.max(1, Math.ceil(total / data.pageSize)),
    };
  });

export const adminSearchUserByEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ q: z.string().min(1).max(200) }).parse(data))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await (context.supabase as any).rpc(
      "admin_search_users_by_email",
      { q: data.q.trim() },
    );
    if (error) throw new Error(error.message);
    return {
      results: ((rows ?? []) as Array<{
        id: string;
        email: string | null;
        full_name: string | null;
        is_admin: boolean;
      }>),
    };
  });

export const adminUserCount = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { count, error } = await supabaseAdmin
      .from("profiles")
      .select("id", { count: "exact", head: true });
    if (error) throw new Error(error.message);
    return { count: count ?? 0 };
  });

export const adminSetUserRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({
      user_id: z.string().uuid(),
      role: z.enum(["admin", "customer"]),
      grant: z.boolean(),
    }).parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    // Prevent removing your own last admin role (lockout guard)
    if (data.user_id === context.userId && data.role === "admin" && !data.grant) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { count } = await supabaseAdmin
        .from("user_roles")
        .select("id", { count: "exact", head: true })
        .eq("role", "admin");
      if ((count ?? 0) <= 1) throw new Error("Cannot revoke the last admin.");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (data.grant) {
      const { error } = await supabaseAdmin
        .from("user_roles")
        .insert({ user_id: data.user_id, role: data.role });
      if (error && !error.message.toLowerCase().includes("duplicate")) throw new Error(error.message);
    } else {
      const { error } = await supabaseAdmin
        .from("user_roles")
        .delete()
        .eq("user_id", data.user_id)
        .eq("role", data.role);
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

export const adminListProductOverrides = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { data, error } = await context.supabase.from("product_overrides").select("*");
    if (error) throw new Error(error.message);
    return { overrides: data ?? [] };
  });

export const adminUpsertProductOverride = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({
      slug: z.string().min(1).max(120),
      price_inr: z.number().int().min(0).max(1_000_000).nullable(),
      stock: z.number().int().min(0).max(1_000_000).nullable(),
      active: z.boolean(),
      name: z.string().max(200).nullable().optional(),
      tagline: z.string().max(300).nullable().optional(),
      description: z.string().max(4000).nullable().optional(),
      category: z.string().max(80).nullable().optional(),
      image_url: z
        .string()
        .max(1000)
        .refine(
          (v) => v === "" || v.startsWith("/") || /^https?:\/\//.test(v),
          { message: "Image URL must start with /, http://, or https://" },
        )
        .nullable()
        .optional(),
      benefits: z.array(z.string().max(300)).max(20).nullable().optional(),
      ingredients: z.array(z.string().max(300)).max(30).nullable().optional(),
      usage: z.string().max(1000).nullable().optional(),
      deleted: z.boolean().optional(),
      featured: z.boolean().optional(),
      best_seller: z.boolean().nullable().optional(),
    }).parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("product_overrides").upsert(data, { onConflict: "slug" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminDeleteProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ slug: z.string().min(1).max(120) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Soft-delete: mark deleted=true and active=false so overlay hides it.
    const { error } = await supabaseAdmin
      .from("product_overrides")
      .upsert({ slug: data.slug, deleted: true, active: false }, { onConflict: "slug" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });