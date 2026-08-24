import { createFileRoute } from "@tanstack/react-router";
import { LegalLayout } from "@/components/legal-layout";
import { absoluteUrl } from "@/lib/site-url";
import { breadcrumbScript, socialImageMeta } from "@/lib/seo";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy — Wellkynd" },
      {
        name: "description",
        content:
          "How Wellkynd collects, stores, and uses your personal data — plus the choices and rights you have as a customer.",
      },
      { property: "og:title", content: "Privacy Policy — Wellkynd" },
      {
        property: "og:description",
        content:
          "Read our privacy commitments: what we collect, how we use it, and how we keep your data safe.",
      },
      { property: "og:url", content: absoluteUrl("/privacy") },
      ...socialImageMeta(),
    ],
    links: [{ rel: "canonical", href: absoluteUrl("/privacy") }],
    scripts: [breadcrumbScript([{ name: "Privacy Policy", path: "/privacy" }])],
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
        Your data is used to process orders, provide customer support, and send occasional health
        updates. We never sell your personal data.
      </p>
      <h2>Contact</h2>
      <p>Reach us via the Contact page with any privacy questions.</p>
    </LegalLayout>
  ),
});
