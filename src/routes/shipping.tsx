import { createFileRoute } from "@tanstack/react-router";
import { LegalLayout } from "@/components/legal-layout";

export const Route = createFileRoute("/shipping")({
  head: () => ({
    meta: [
      { title: "Shipping — Punita Tandon" },
      { name: "description", content: "Shipping timelines, costs, and coverage." },
    ],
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