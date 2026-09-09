import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { loose } from "./db-loose";

export type PublicReview = {
  id: string;
  rating: number;
  title: string | null;
  body: string | null;
  author_name: string | null;
  created_at: string;
};

function publicClient() {
  const url = (process.env["APP_SUPABASE_URL"] ?? process.env["SUPABASE_URL"])!;
  const key = (process.env["APP_SUPABASE_PUBLISHABLE_KEY"] ?? process.env["SUPABASE_PUBLISHABLE_KEY"])!;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input: RequestInfo | URL, init?: RequestInit) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization");
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

/** Public: every visitor can read reviews for a product. */
export const listProductReviews = createServerFn({ method: "GET" })
  .inputValidator((data: unknown) =>
    z.object({ productSlug: z.string().trim().min(1).max(120) }).parse(data),
  )
  .handler(async ({ data }) => {
    const { data: rows, error } = await loose(publicClient())
      .from("reviews")
      .select("id, rating, title, body, author_name, created_at")
      .eq("product_slug", data.productSlug)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) {
      console.error("[reviews] list failed", error);
      return { reviews: [] as PublicReview[], average: 0, count: 0 };
    }
    const reviews = (rows ?? []) as unknown as PublicReview[];
    const count = reviews.length;
    const average = count ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / count) * 10) / 10 : 0;
    return { reviews, average, count };
  });

/** Tells the product page whether this signed-in user may write a review. */
export const getReviewEligibility = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ productSlug: z.string().trim().min(1).max(120) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const db = loose(context.supabase);
    const { data: purchased } = await db.rpc("has_purchased", {
      _user_id: context.userId,
      _product_slug: data.productSlug,
    });
    const { data: mine } = await db
      .from("reviews")
      .select("id, rating, title, body")
      .eq("user_id", context.userId)
      .eq("product_slug", data.productSlug)
      .maybeSingle();
    return {
      canReview: purchased === true,
      existing: (mine ?? null) as { id: string; rating: number; title: string | null; body: string | null } | null,
    };
  });

const upsertSchema = z.object({
  productSlug: z.string().trim().min(1).max(120),
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().max(120).optional().default(""),
  body: z.string().trim().max(2000).optional().default(""),
});

/**
 * Writes a review as the signed-in user. RLS additionally enforces that they
 * actually bought the product, so a forged request cannot create a review.
 */
export const upsertReview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => upsertSchema.parse(data))
  .handler(async ({ data, context }) => {
    const db = loose(context.supabase);
    const { data: purchased } = await db.rpc("has_purchased", {
      _user_id: context.userId,
      _product_slug: data.productSlug,
    });
    if (purchased !== true) {
      throw new Error("Only verified buyers can review this product.");
    }

    const { data: profile } = await context.supabase
      .from("profiles")
      .select("full_name")
      .eq("id", context.userId)
      .maybeSingle();

    const { error } = await db.from("reviews").upsert(
      {
        user_id: context.userId,
        product_slug: data.productSlug,
        rating: data.rating,
        title: data.title || null,
        body: data.body || null,
        author_name: profile?.full_name ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,product_slug" },
    );
    if (error) {
      console.error("[reviews] upsert failed", error);
      throw new Error("Could not save your review. Please try again.");
    }
    return { ok: true };
  });

export const deleteMyReview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ productSlug: z.string().trim().min(1).max(120) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    await loose(context.supabase)
      .from("reviews")
      .delete()
      .eq("user_id", context.userId)
      .eq("product_slug", data.productSlug);
    return { ok: true };
  });
