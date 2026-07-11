import { createFileRoute, Link } from "@tanstack/react-router";
import founder from "@/assets/founder.jpg";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "About the Founder — Certified Gut Health Coach | GutGood" },
      {
        name: "description",
        content:
          "Meet Punita Tandon, a certified gut health coach with a decade of experience — combining nutrition, herbs and simple habits for real digestive relief.",
      },
      { property: "og:title", content: "About the Founder — Certified Gut Health Coach | GutGood" },
      {
        property: "og:description",
        content: "A decade of gut health coaching, distilled into a small-batch shelf you can trust.",
      },
      { property: "og:image", content: founder },
      { property: "og:url", content: "https://thrive-wares.lovable.app/about" },
    ],
    links: [{ rel: "canonical", href: "https://thrive-wares.lovable.app/about" }],
  }),
  component: AboutPage,
});

function AboutPage() {
  return (
    <div className="mx-auto max-w-5xl px-6 py-20">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Our Story</p>
      <h1 className="mt-3 max-w-3xl text-4xl font-medium tracking-tight md:text-5xl">
        Old wisdom, made simple for today.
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
            people feel good in their body again — through simple food, gentle habits and
            trusted herbs.
          </p>
          <p>
            GutGood started from a simple frustration: most supplement shelves are full of
            products that either don't work or don't tell you what's really inside. We wanted a
            shelf we could trust ourselves — and share with the people we coach.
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