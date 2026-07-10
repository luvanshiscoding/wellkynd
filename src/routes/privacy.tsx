import { createFileRoute } from "@tanstack/react-router";
import { LegalLayout } from "@/components/legal-layout";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy — Punita Tandon" },
      { name: "description", content: "How we collect, store, and use your data." },
    ],
  }),
  component: () => (
    <LegalLayout title="Privacy Policy" updated="Last updated: July 2026">
      <p>
        We respect your privacy. This policy explains what information we collect, how we use it,
        and the choices you have.
      </p>
      <h2>Information we collect</h2>
      <p>
        We collect the information you provide when creating an account, placing an order, or
        subscribing to our newsletter — including name, email, shipping address, and order history.
      </p>
      <h2>How we use your information</h2>
      <p>
        Your data is used to process orders, provide customer support, and send occasional wellness
        updates. We never sell your personal data.
      </p>
      <h2>Contact</h2>
      <p>Reach us via the Contact page with any privacy questions.</p>
    </LegalLayout>
  ),
});