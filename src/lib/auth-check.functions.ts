import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const checkEmailExists = createServerFn({ method: "POST" })
  .inputValidator((data) => z.object({ email: z.string().email() }).parse(data))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const email = data.email.trim().toLowerCase();
    // Admin API listUsers doesn't filter by email server-side; page through a reasonable window.
    // For a typical site this is fine; scale later with a dedicated index if needed.
    const { data: res, error } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (error) throw error;
    const exists = res.users.some((u) => (u.email ?? "").toLowerCase() === email);
    return { exists };
  });