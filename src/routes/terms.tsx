import { createFileRoute } from "@tanstack/react-router";
import { LegalLayout } from "@/components/legal-layout";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of Service — Punita Tandon" },
      {
        name: "description",
        content:
          "The terms that govern use of the Punita Tandon Apothecary website, orders, and product usage — please review before placing an order.",
      },
      { property: "og:title", content: "Terms of Service — Punita Tandon" },
      {
        property: "og:description",
        content:
          "Read the terms of service for shopping and using content from Punita Tandon Apothecary.",
      },
      { property: "og:url", content: "https://thrive-wares.lovable.app/terms" },
    ],
    links: [{ rel: "canonical", href: "https://thrive-wares.lovable.app/terms" }],
  }),
  component: () => (
    <LegalLayout title="Terms of Service" updated="Last updated: July 2026">
      <p>
        By using this website, you agree to these terms. Our products are dietary supplements — they
        are not intended to diagnose, treat, cure, or prevent any disease.
      </p>
      <h2>Wellness disclaimer</h2>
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