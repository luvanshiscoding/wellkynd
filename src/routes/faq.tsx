import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { absoluteUrl } from "@/lib/site-url";
import { breadcrumbScript, socialImageMeta } from "@/lib/seo";

const faqs = [
  {
    q: "How soon will I see results?",
    a: "Most people notice better digestion and more energy within 2–3 weeks. Deeper changes in your gut usually take 8–12 weeks.",
  },
  {
    q: "Are these products safe during pregnancy or breastfeeding?",
    a: "Some are, some are not. Please consult your healthcare provider before starting any supplement during pregnancy or breastfeeding.",
  },
  {
    q: "Do you ship across India?",
    a: "Yes. We ship to all serviceable pincodes in India. Free shipping on orders above ₹1,500.",
  },
  {
    q: "Are the products third-party tested?",
    a: "Yes. Every batch is tested by independent, accredited labs for heavy metals, safety, and label accuracy.",
  },
  {
    q: "Can I book a 1:1 coaching session with a gut health coach?",
    a: "Yes — reach out through the Contact page for availability and pricing.",
  },
];

export const Route = createFileRoute("/faq")({
  head: () => ({
    meta: [
      { title: "Wellness FAQ — Supplements, Shipping & Coaching | Wellkynd" },
      {
        name: "description",
        content: "Answers to common questions about our clean supplements, shipping across India, and 1:1 coaching sessions.",
      },
      { property: "og:title", content: "Wellness FAQ — Supplements, Shipping & Coaching | Wellkynd" },
      { property: "og:description", content: "Common wellness questions, thoughtfully answered." },
      { property: "og:url", content: absoluteUrl("/faq") },
      ...socialImageMeta(),
    ],
    links: [{ rel: "canonical", href: absoluteUrl("/faq") }],
    scripts: [
      breadcrumbScript([{ name: "FAQ", path: "/faq" }]),
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: faqs.map((f) => ({
            "@type": "Question",
            name: f.q,
            acceptedAnswer: { "@type": "Answer", text: f.a },
          })),
        }),
      },
    ],
  }),
  component: FaqPage,
});

function FaqPage() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <div className="mx-auto grid max-w-6xl gap-12 px-6 py-16 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.35fr)] lg:gap-16 lg:px-10 lg:py-20 xl:px-14">
      <div className="min-w-0 lg:max-w-sm">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Support</p>
        <h1 className="mt-3 text-4xl font-medium tracking-tight md:text-5xl">Frequently asked</h1>
      </div>

      <div className="min-w-0 space-y-3">
        {faqs.map((f, i) => {
          const isOpen = open === i;
          return (
            <div key={f.q} className="rounded-2xl bg-card ring-1 ring-border/60">
              <button
                type="button"
                onClick={() => setOpen(isOpen ? null : i)}
                className="flex w-full items-center justify-between px-6 py-5 text-left"
                aria-expanded={isOpen}
              >
                <span className="text-sm font-medium">{f.q}</span>
                <ChevronDown
                  className={`size-4 text-primary transition-transform ${isOpen ? "rotate-180" : ""}`}
                />
              </button>
              {isOpen ? (
                <p className="px-6 pb-6 text-sm leading-relaxed text-foreground/80">{f.a}</p>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
