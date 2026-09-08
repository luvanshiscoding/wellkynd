import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { currentRequest, enforceRateLimit, identityFromRequest } from "./rate-limit.server";

const feedbackSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(255),
  phone: z.string().trim().max(20).optional().nullable(),
  message: z.string().trim().min(1).max(2000),
  // Honeypot — bots fill hidden fields, humans don't.
  company: z.string().max(200).optional(),
});

// Public: anyone (signed in or not) can submit feedback, but only a few times
// per hour per caller.
export const submitFeedback = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => feedbackSchema.parse(data))
  .handler(async ({ data }) => {
    if (data.company && data.company.trim().length > 0) return { ok: true };

    const request = await currentRequest();
    await enforceRateLimit(
      "feedback",
      identityFromRequest(request),
      5,
      3600,
      "You've sent a few messages already. Please try again in a little while.",
    );

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const phone = data.phone && data.phone.trim() ? data.phone.trim() : null;
    const { error } = await supabaseAdmin.from("feedback").insert({
      name: data.name,
      email: data.email,
      phone,
      message: data.message,
    });
    if (error) {
      console.error("feedback insert failed", error);
      throw new Error("Could not send your message. Please try again.");
    }
    return { ok: true };
  });

// Admin-only helpers
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function assertAdmin(supabase: any, userId: string) {
  const { data, error } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Forbidden");
}

export const adminListFeedback = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("feedback")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw new Error(error.message);
    return {
      feedback: (data ?? []) as Array<{
        id: string;
        user_id: string | null;
        name: string;
        email: string;
        phone: string | null;
        message: string;
        is_read: boolean;
        created_at: string;
      }>,
    };
  });

export const adminMarkFeedbackRead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ id: z.string().uuid(), is_read: z.boolean() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { error } = await context.supabase
      .from("feedback")
      .update({ is_read: data.is_read })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminDeleteFeedback = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { error } = await context.supabase.from("feedback").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });