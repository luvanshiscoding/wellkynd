import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { currentRequest, enforceRateLimit, identityFromRequest } from "./rate-limit.server";

const eventSchema = z.object({
  eventType: z.enum(["add_to_cart", "add_to_wishlist"]),
  productSlug: z.string().trim().min(1).max(120),
  qty: z.number().int().min(1).max(50).default(1),
  guestSessionId: z.string().trim().max(64).nullable().optional(),
  email: z.string().trim().email().max(254).nullable().optional(),
});

/** Resolves the signed-in user from the request bearer token, if present. */
async function userFromRequest(request: Request | null): Promise<{ id: string; email: string | null } | null> {
  const header = request?.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token) return null;
  try {
    const { createClient } = await import("@supabase/supabase-js");
    const url = process.env["APP_SUPABASE_URL"] ?? process.env["SUPABASE_URL"];
    const key =
      process.env["APP_SUPABASE_PUBLISHABLE_KEY"] ?? process.env["SUPABASE_PUBLISHABLE_KEY"];
    if (!url || !key) return null;
    const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data } = await client.auth.getUser(token);
    if (!data.user) return null;
    return { id: data.user.id, email: data.user.email ?? null };
  } catch {
    return null;
  }
}

/**
 * Records an add-to-cart / add-to-wishlist marketing event.
 * The client only calls this when the visitor accepted cookies; the row also
 * stores that fact so downstream campaigns can be filtered again server-side.
 * `template_id` (1-5) is randomised here so Resend campaigns rotate copy.
 */
export const trackShopEvent = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => eventSchema.parse(data))
  .handler(async ({ data }) => {
    const request = await currentRequest();
    const user = await userFromRequest(request);
    const identity = identityFromRequest(request, user?.id ?? null);
    await enforceRateLimit("track_event", identity, 120, 60);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await (supabaseAdmin as unknown as {
      from: (t: string) => { insert: (v: unknown) => Promise<{ error: unknown }> };
    })
      .from("tracking_events")
      .insert({
        user_id: user?.id ?? null,
        guest_session_id: user ? null : data.guestSessionId ?? null,
        event_type: data.eventType,
        email: user?.email ?? data.email ?? null,
        product_slug: data.productSlug,
        qty: data.qty,
        template_id: Math.floor(Math.random() * 5) + 1,
        consent_granted: true,
      });
    if (error) {
      console.error("[tracking] insert failed", error);
      return { ok: false };
    }
    return { ok: true };
  });

/** Attaches events captured while browsing as a guest to the new account. */
export const mergeGuestTracking = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ guestSessionId: z.string().trim().min(1).max(64) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: merged, error } = await (supabaseAdmin as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
    }).rpc("merge_guest_tracking", {
      _user_id: context.userId,
      _guest_session_id: data.guestSessionId,
      _email: (context.claims as { email?: string } | null)?.email ?? null,
    });
    if (error) {
      console.error("[tracking] merge failed", error);
      return { merged: 0 };
    }
    return { merged: typeof merged === "number" ? merged : 0 };
  });

/** Stores marketing consent for the popup and the opt-in checkboxes. */
export const recordMarketingConsent = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) =>
    z
      .object({
        email: z.string().trim().email().max(254),
        source: z.string().trim().max(60).default("first_purchase_popup"),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const request = await currentRequest();
    const user = await userFromRequest(request);
    const identity = identityFromRequest(request, user?.id ?? null);
    await enforceRateLimit("marketing_consent", identity, 10, 3600);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await (supabaseAdmin as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ error: unknown }>;
    }).rpc("record_marketing_consent", {
      _user_id: user?.id ?? null,
      _email: data.email.toLowerCase(),
      _source: data.source,
    });
    if (error) {
      console.error("[consent] record failed", error);
      throw new Error("Something went wrong. Please try again.");
    }
    return { ok: true, code: "FIRST10" };
  });
