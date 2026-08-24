import { createFileRoute } from "@tanstack/react-router";
import { LegalLayout } from "@/components/legal-layout";
import { absoluteUrl } from "@/lib/site-url";
import { breadcrumbScript, socialImageMeta } from "@/lib/seo";

export const Route = createFileRoute("/shipping")({
  head: () => ({
    meta: [
      { title: "Shipping — Wellkynd" },
      {
        name: "description",
        content:
          "Shipping timelines, costs, and coverage across India — plus how to track your Wellkynd order from dispatch to delivery.",
      },
      { property: "og:title", content: "Shipping — Wellkynd" },
      {
        property: "og:description",
        content:
          "How and when we ship: rates, transit times, free shipping thresholds, and tracking details.",
      },
      { property: "og:url", content: absoluteUrl("/shipping") },
      ...socialImageMeta(),
    ],
    links: [{ rel: "canonical", href: absoluteUrl("/shipping") }],
    scripts: [breadcrumbScript([{ name: "Shipping", path: "/shipping" }])],
  }),
  component: () => (
    <LegalLayout title="Shipping" updated="Last updated: July 2026">
      <p>We ship across India from our fulfilment centre in Mumbai.</p>
      <h2>Timelines</h2>
      <p>Orders ship within 2 business days. Delivery takes 3–7 business days depending on your location.</p>
      <h2>Costs</h2>
      <p>Free shipping on orders above ₹1,500. Flat rate of ₹99 on all other orders.</p>
      <h2>Tracking</h2>
      <p>You'll receive an email with tracking information once your order ships.</p>
    </LegalLayout>
  ),
});
