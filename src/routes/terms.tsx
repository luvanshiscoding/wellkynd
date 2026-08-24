import { createFileRoute } from "@tanstack/react-router";
import { LegalLayout } from "@/components/legal-layout";
import { absoluteUrl } from "@/lib/site-url";
import { breadcrumbScript, socialImageMeta } from "@/lib/seo";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of Service — Wellkynd" },
      {
        name: "description",
        content:
          "The terms that govern use of the Wellkynd website, orders, and product usage — please review before placing an order.",
      },
      { property: "og:title", content: "Terms of Service — Wellkynd" },
      {
        property: "og:description",
        content:
          "Read the terms of service for shopping and using content from Wellkynd.",
      },
      { property: "og:url", content: absoluteUrl("/terms") },
      ...socialImageMeta(),
    ],
    links: [{ rel: "canonical", href: absoluteUrl("/terms") }],
    scripts: [breadcrumbScript([{ name: "Terms of Service", path: "/terms" }])],
  }),
  component: () => (
    <LegalLayout title="Terms of Service" updated="Last updated: July 2026">
      <p>
        By using this website, you agree to these terms. Our products are dietary supplements — they
        are not intended to diagnose, treat, cure, or prevent any disease.
      </p>
      <h2>Health disclaimer</h2>
      <p>
        Content on this site is for educational purposes only and does not replace professional
        medical advice. Please consult your healthcare provider before starting any new supplement
        regimen.
      </p>
      <h2>Orders and payments</h2>
      <p>
        All prices are in Indian Rupees (INR). We reserve the right to modify or discontinue
        products at any time.
      </p>
    </LegalLayout>
  ),
});
