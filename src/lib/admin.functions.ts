import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createHmac, timingSafeEqual } from "node:crypto";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { products } from "./products";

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

// Public: does any admin already exist? Used to gate the bootstrap flow.
export const adminExists = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { count, error } = await supabaseAdmin
    .from("user_roles")
    .select("id", { count: "exact", head: true })
    .eq("role", "admin");
  if (error) throw new Error(error.message);
  return { exists: (count ?? 0) > 0 };
});

// First-user-becomes-admin bootstrap: only works when zero admins exist yet.
export const bootstrapFirstAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { count, error } = await supabaseAdmin
      .from("user_roles")
      .select("id", { count: "exact", head: true })
      .eq("role", "admin");
    if (error) throw new Error(error.message);
    if ((count ?? 0) > 0) throw new Error("An admin already exists. Ask an existing admin to grant you access.");
    const { error: insErr } = await supabaseAdmin
      .from("user_roles")
      .insert({ user_id: context.userId, role: "admin" });
    if (insErr) throw new Error(insErr.message);
    return { ok: true };
  });

// Persist a paid order (called after client-side Razorpay verify)
export const persistPaidOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({
      razorpay_order_id: z.string().min(1).max(200),
      razorpay_payment_id: z.string().min(1).max(200),
      razorpay_signature: z.string().min(1).max(500),
      items: z.array(z.object({ slug: z.string().max(120), qty: z.number().int().min(1).max(50) })).max(50),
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
    }).parse(data),
  )
  .handler(async ({ data, context }) => {
    // Server-side signature verification — never trust client-supplied payment IDs alone
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keySecret) throw new Error("Razorpay not configured");
    const expected = createHmac("sha256", keySecret)
      .update(`${data.razorpay_order_id}|${data.razorpay_payment_id}`)
      .digest("hex");
    const a = Buffer.from(expected);
    const b = Buffer.from(data.razorpay_signature);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new Error("Invalid payment signature");
    }

    // Recompute totals server-side from trusted product catalog
    let subtotal = 0;
    for (const line of data.items) {
      const p = products.find((x) => x.slug === line.slug);
      if (!p) continue;
      subtotal += p.price * line.qty;
    }
    const shipping = subtotal >= 1500 || subtotal === 0 ? 0 : 99;
    const total = subtotal + shipping;

    const { supabase, userId, claims } = context;
    const { data: savedOrder, error } = await supabase.from("orders").insert({
      user_id: userId,
      razorpay_order_id: data.razorpay_order_id,
      razorpay_payment_id: data.razorpay_payment_id,
      subtotal_inr: subtotal,
      shipping_inr: shipping,
      total_inr: total,
      currency: "INR",
      status: "paid",
      items: data.items,
      address: data.address,
      customer_email: (claims as { email?: string } | null)?.email ?? null,
    }).select("id, order_number").single();
    const isDuplicate = error && error.message.includes("duplicate");
    if (error && !isDuplicate) throw new Error(error.message);

    // Decrement stock for each purchased item. Only runs on the first
    // successful insert (duplicate = already processed, don't double-decrement).
    if (!isDuplicate) {
      try {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        for (const line of data.items) {
          const { error: decErr } = await (supabaseAdmin as any).rpc(
            "decrement_product_stock",
            { _slug: line.slug, _qty: line.qty },
          );
          if (decErr) console.error("decrement_product_stock failed", line.slug, decErr);
        }
      } catch (e) {
        console.error("stock decrement error", e);
      }
    }
    if (isDuplicate) {
      const { data: existing, error: existingError } = await supabase
        .from("orders")
        .select("id, order_number")
        .eq("razorpay_order_id", data.razorpay_order_id)
        .eq("user_id", userId)
        .single();
      if (existingError) throw new Error(existingError.message);
      return { ok: true, order: existing };
    }
    return { ok: true, order: savedOrder };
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
      status: z.enum(["paid", "packed", "shipped", "delivered", "refunded", "cancelled"]),
    }).parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { error } = await context.supabase.from("orders").update({ status: data.status }).eq("id", data.id);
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
    const { error } = await context.supabase.from("product_overrides").upsert(data, { onConflict: "slug" });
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
    // Soft-delete: mark deleted=true and active=false so overlay hides it.
    const { error } = await context.supabase
      .from("product_overrides")
      .upsert({ slug: data.slug, deleted: true, active: false }, { onConflict: "slug" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });