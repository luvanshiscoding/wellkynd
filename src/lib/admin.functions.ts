import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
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
    const { error } = await supabase.from("orders").insert({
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
    });
    if (error && !error.message.includes("duplicate")) throw new Error(error.message);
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
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: roles, error: rErr } = await supabaseAdmin
      .from("user_roles")
      .select("user_id")
      .eq("role", "admin");
    if (rErr) throw new Error(rErr.message);
    const ids = (roles ?? []).map((r) => r.user_id);
    if (ids.length === 0) return { admins: [] as { id: string; email: string | null; full_name: string | null }[] };
    const [{ data: profiles }, { data: authUsers }] = await Promise.all([
      supabaseAdmin.from("profiles").select("id, full_name").in("id", ids),
      (supabaseAdmin as any).schema("auth").from("users").select("id, email").in("id", ids),
    ]);
    const nameMap = new Map<string, string | null>((profiles ?? []).map((p: any) => [p.id, p.full_name ?? null]));
    const emailMap = new Map<string, string | null>((authUsers ?? []).map((u: any) => [u.id, u.email ?? null]));
    return {
      admins: ids.map((id) => ({
        id: id as string,
        email: emailMap.get(id) ?? null,
        full_name: nameMap.get(id) ?? null,
      })),
    };
  });

export const adminSearchUserByEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ q: z.string().min(1).max(200) }).parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: users, error } = await (supabaseAdmin as any)
      .schema("auth")
      .from("users")
      .select("id, email")
      .ilike("email", `%${data.q.trim()}%`)
      .limit(10);
    if (error) throw new Error(error.message);
    const ids = (users ?? []).map((u: any) => u.id);
    const [{ data: profiles }, { data: roles }] = await Promise.all([
      ids.length
        ? supabaseAdmin.from("profiles").select("id, full_name").in("id", ids)
        : Promise.resolve({ data: [] as any[] }),
      ids.length
        ? supabaseAdmin.from("user_roles").select("user_id, role").in("user_id", ids)
        : Promise.resolve({ data: [] as any[] }),
    ]);
    const nameMap = new Map((profiles ?? []).map((p: any) => [p.id, p.full_name]));
    const adminSet = new Set((roles ?? []).filter((r: any) => r.role === "admin").map((r: any) => r.user_id));
    return {
      results: (users ?? []).map((u: any) => ({
        id: u.id,
        email: u.email,
        full_name: nameMap.get(u.id) ?? null,
        is_admin: adminSet.has(u.id),
      })),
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
      image_url: z.string().url().max(1000).nullable().optional(),
      benefits: z.array(z.string().max(300)).max(20).nullable().optional(),
      ingredients: z.array(z.string().max(300)).max(30).nullable().optional(),
      usage: z.string().max(1000).nullable().optional(),
      deleted: z.boolean().optional(),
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