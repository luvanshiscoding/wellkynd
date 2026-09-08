import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { currentRequest, enforceRateLimit, identityFromRequest } from "./rate-limit.server";

const schema = z.object({
  email: z.string().trim().email().max(254),
  source: z.string().trim().max(60).optional(),
  // Honeypot: real users never fill this hidden field.
  company: z.string().max(200).optional(),
});

export const subscribeToNewsletter = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => schema.parse(data))
  .handler(async ({ data }) => {
    if (data.company && data.company.trim().length > 0) {
      // Silently accept bot submissions without writing anything.
      return { ok: true, alreadySubscribed: false };
    }

    const request = await currentRequest();
    const identity = identityFromRequest(request);
    await enforceRateLimit("newsletter", identity, 5, 3600, "Too many sign-ups from this connection. Please try again later.");

    const email = data.email.trim().toLowerCase();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: existing } = await supabaseAdmin
      .from("newsletter_subscribers")
      .select("id")
      .eq("email", email)
      .maybeSingle();
    if (existing) return { ok: true, alreadySubscribed: true };

    const { error } = await supabaseAdmin
      .from("newsletter_subscribers")
      .insert({ email, source: (data.source ?? "site").slice(0, 60) });

    if (error) {
      const code = (error as { code?: string }).code;
      if (code === "23505") return { ok: true, alreadySubscribed: true };
      console.error("newsletter subscribe failed", error);
      throw new Error("Something went wrong. Please try again.");
    }
    return { ok: true, alreadySubscribed: false };
  });
