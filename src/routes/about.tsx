import { createFileRoute, Link } from "@tanstack/react-router";
import founder from "@/assets/founder.jpg";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "About Punita Tandon — Gut Health Coach" },
      {
        name: "description",
        content:
          "Meet Punita Tandon, a certified gut health coach on a mission to make premium, evidence-based wellness accessible.",
      },
      { property: "og:title", content: "About Punita Tandon — Gut Health Coach" },
      {
        property: "og:description",
        content: "A decade of clinical practice, distilled into an apothecary you can trust.",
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
        Bridging ancient wisdom and modern gut science.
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
            Punita Tandon is a certified functional gut health coach with over a decade of
            experience helping people restore digestive resilience through evidence-based
            nutrition and traditional botanical wisdom.
          </p>
          <p>
            Punita Tandon Apothecary was born out of a simple frustration: the wellness aisle is
            full of products that either compromise on potency or on transparency. We wanted a
            shelf we could trust for ourselves and for the people we coach.
          </p>
          <p>
            Every formula is designed with clinical researchers, produced in small batches, and
            third-party tested for purity. Nothing on our shelf carries ingredients we wouldn't
            use ourselves.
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