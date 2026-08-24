import { createFileRoute, Link } from "@tanstack/react-router";
import founder from "@/assets/founder.png?format=webp&quality=78&w=900";
import { absoluteUrl } from "@/lib/site-url";
import { breadcrumbScript, socialImageMeta } from "@/lib/seo";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "About the Founder — Certified Gut Health Coach | Wellkynd" },
      {
        name: "description",
        content:
          "Meet Punita Tandon, a certified gut health coach with a decade of experience — combining nutrition, herbs and simple habits for real digestive relief.",
      },
      { property: "og:title", content: "About the Founder — Certified Gut Health Coach | Wellkynd" },
      {
        property: "og:description",
        content: "A decade of gut health coaching, turned into a small line of supplements you can trust.",
      },
      ...socialImageMeta(founder),
      { property: "og:url", content: absoluteUrl("/about") },
    ],
    links: [{ rel: "canonical", href: absoluteUrl("/about") }],
    scripts: [breadcrumbScript([{ name: "About", path: "/about" }])],
  }),
  component: AboutPage,
});

function AboutPage() {
  return (
    <div className="mx-auto max-w-5xl px-6 py-20">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Our Story</p>
      <h1 className="mt-3 max-w-3xl text-4xl font-medium tracking-tight md:text-5xl">
        Simple supplements for real gut health.
      </h1>

      <div className="mt-12 grid gap-12 md:grid-cols-2 md:items-start">
        <img
          src={founder}
          alt="Punita Tandon"
          width={1000}
          height={1200}
          loading="lazy"
          className="w-full rounded-3xl object-cover ring-1 ring-border/60"
        />
        <div className="space-y-6 text-base leading-relaxed text-foreground/85">
          <p>
            Punita Tandon is a certified gut health coach who has spent over a decade helping
            people fix bloating, sluggish digestion and low energy — with simple food, better
            habits and trusted herbs.
          </p>
          <p>
            Wellkynd started from a simple frustration: most gut health products either don't
            work or don't tell you what's really inside. We wanted a short line of supplements
            we'd give our own clients — and use ourselves.
          </p>
          <p>
            Every formula is made in small batches, lab-tested, and free of anything we
            wouldn't take ourselves. No fluff, no filler, no fine print.
          </p>
          <div className="pt-4">
            <Link
              to="/shop"
              className="inline-flex rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground"
            >
              Shop the collection
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
