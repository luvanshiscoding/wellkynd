import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const slugSchema = z.object({ productSlug: z.string().trim().min(1).max(120) });

export const listWishlist = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("wishlists")
      .select("id, product_slug, created_at")
      .order("created_at", { ascending: false });
    if (error) {
      console.error("[wishlist] list failed", error);
      return { items: [] as Array<{ id: string; product_slug: string; created_at: string }> };
    }
    return { items: (data ?? []) as Array<{ id: string; product_slug: string; created_at: string }> };
  });

export const addToWishlist = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => slugSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("wishlists")
      .insert({ user_id: context.userId, product_slug: data.productSlug });
    // 23505 = already saved; treat as success so the heart stays filled.
    if (error && (error as { code?: string }).code !== "23505") {
      console.error("[wishlist] add failed", error);
      throw new Error("Could not save this item. Please try again.");
    }
    return { ok: true };
  });

export const removeFromWishlist = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => slugSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("wishlists")
      .delete()
      .eq("user_id", context.userId)
      .eq("product_slug", data.productSlug);
    if (error) {
      console.error("[wishlist] remove failed", error);
      throw new Error("Could not remove this item. Please try again.");
    }
    return { ok: true };
  });
