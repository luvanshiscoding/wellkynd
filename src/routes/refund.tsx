import { createFileRoute } from "@tanstack/react-router";
import { LegalLayout } from "@/components/legal-layout";
import { absoluteUrl } from "@/lib/site-url";
import { breadcrumbScript, socialImageMeta } from "@/lib/seo";

export const Route = createFileRoute("/refund")({
  head: () => ({
    meta: [
      { title: "Refund Policy — Wellkynd" },
      {
        name: "description",
        content:
          "Our returns and refund policy — eligibility windows, how to request a refund, and how we handle damaged or incorrect orders.",
      },
      { property: "og:title", content: "Refund Policy — Wellkynd" },
      {
        property: "og:description",
        content:
          "Full details on returns, refunds, and replacements for Wellkynd orders.",
      },
      { property: "og:url", content: absoluteUrl("/refund") },
      ...socialImageMeta(),
    ],
    links: [{ rel: "canonical", href: absoluteUrl("/refund") }],
    scripts: [breadcrumbScript([{ name: "Refund Policy", path: "/refund" }])],
  }),
  component: () => (
    <LegalLayout title="Refund Policy" updated="Last updated: July 2026">
      <p>We stand by every product we make. If something isn't right, we'll do our best to fix it.</p>
      <h2>Eligibility</h2>
      <p>
        Unopened products can be returned within 14 days of delivery for a full refund. For opened
        products, please contact us — we handle these case by case.
      </p>
      <h2>How to request a refund</h2>
      <p>Email us via the Contact page with your order number and reason for return.</p>
    </LegalLayout>
  ),
});
