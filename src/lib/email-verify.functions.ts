import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { currentRequest, enforceRateLimit, identityFromRequest } from "./rate-limit.server";

// Verify an email address is plausibly deliverable by checking the domain
// has MX records (or a fallback A/AAAA) via DNS-over-HTTPS. This catches
// typo domains and non-existent domains without any paid service. It does
// NOT prove the specific mailbox exists — the confirmation email closes
// that loop — and it never reveals whether an account exists.
export const verifyEmailDeliverable = createServerFn({ method: "POST" })
  .inputValidator((data) => z.object({ email: z.string().email().max(254) }).parse(data))
  .handler(async ({ data }) => {
    const request = await currentRequest();
    await enforceRateLimit("email_verify", identityFromRequest(request), 30, 3600);

    const domain = data.email.trim().toLowerCase().split("@")[1];
    if (!domain) return { deliverable: false, reason: "invalid" as const };

    async function dnsQuery(type: "MX" | "A" | "AAAA") {
      const url = `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=${type}`;
      const res = await fetch(url, { headers: { accept: "application/dns-json" } });
      if (!res.ok) return null;
      return (await res.json()) as { Status: number; Answer?: Array<{ data: string }> };
    }

    try {
      const mx = await dnsQuery("MX");
      if (mx && mx.Status === 0 && mx.Answer && mx.Answer.length > 0) {
        // Reject a "null MX" (RFC 7505: "0 .") — domain explicitly refuses mail.
        const nullMx = mx.Answer.every((a) => /^\s*0\s+\.\s*$/.test(a.data));
        if (nullMx) return { deliverable: false, reason: "no_mail" as const };
        return { deliverable: true };
      }
      // Fallback: some domains accept mail on A/AAAA when no MX is set.
      const a = await dnsQuery("A");
      if (a && a.Status === 0 && a.Answer && a.Answer.length > 0) return { deliverable: true };
      const aaaa = await dnsQuery("AAAA");
      if (aaaa && aaaa.Status === 0 && aaaa.Answer && aaaa.Answer.length > 0) return { deliverable: true };
      return { deliverable: false, reason: "no_domain" as const };
    } catch {
      // On network failure, don't block the user.
      return { deliverable: true, reason: "check_failed" as const };
    }
  });