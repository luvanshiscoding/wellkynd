import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Leaf, ShieldCheck, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import heroImage from "@/assets/hero.jpg";

import { ProductCard } from "@/components/product-card";
import { healthGoals, products } from "@/lib/products";

export const Route = createFileRoute("/")({
  component: Index,
});

function Index() {
  const bestSellers = products.filter((p) => p.bestSeller).slice(0, 4);
  return (
    <>
      {/* Hero */}
      <section className="relative mx-auto max-w-7xl px-6 py-12 md:py-24">
        <HeroSideMark />
        <div className="grid items-center gap-12 md:grid-cols-2">
          <div className="space-y-6 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
              Gut Health · Vitality · Ritual
            </p>
            <TypewriterHeading
              line1="Cultivating"
              line2Prefix="gut"
              words={["harmony", "balance", "vitality", "clarity", "renewal"]}
              line3="through ancient wisdom."
            />
            <p className="mx-auto max-w-[48ch] text-pretty text-base text-foreground/80 md:text-lg">
              Ethically sourced, bioavailable supplements designed by a certified gut health coach to
              restore your inner ecosystem from the ground up.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link
                to="/shop"
                className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-[var(--bark)]"
              >
                Shop the Collection <ArrowRight className="size-4" />
              </Link>
            </div>
          </div>
          <div className="overflow-hidden rounded-3xl ring-1 ring-border/60">
            <img
              src={heroImage}
              alt="Amber glass apothecary bottles on warm linen"
              width={1600}
              height={1408}
              className="aspect-[4/5] w-full object-cover md:aspect-[5/6]"
            />
          </div>
        </div>
      </section>

      {/* Shop by health goal */}
      <section className="border-y border-border/60 bg-[color-mix(in_oklab,var(--secondary)_20%,transparent)]">
        <div className="mx-auto flex max-w-7xl flex-col items-center gap-6 px-6 py-14">
          <p className="text-xs font-semibold uppercase tracking-widest text-accent">
            Shop by health goal
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            {healthGoals.map((g) => (
              <Link
                key={g}
                to="/shop"
                search={{ goal: g }}
                className="rounded-full bg-background px-5 py-2 text-sm font-medium ring-1 ring-border transition-colors hover:bg-primary hover:text-primary-foreground hover:ring-primary"
              >
                {g}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Best sellers */}
      <section className="mx-auto max-w-7xl px-6 py-20">
        <div className="mb-10 flex items-end justify-between">
          <h2 className="text-3xl font-medium tracking-tight md:text-4xl">Apothecary Essentials</h2>
          <Link
            to="/shop"
            className="border-b border-border pb-1 text-sm font-medium text-foreground hover:border-primary hover:text-primary"
          >
            View all products
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-6 md:grid-cols-4 md:gap-8">
          {bestSellers.map((p, i) => (
            <ProductCard key={p.slug} product={p} index={i} />
          ))}
        </div>
      </section>

      {/* Why choose us */}
      <section className="border-y border-border/60 bg-card">
        <div className="mx-auto grid max-w-7xl gap-12 px-6 py-20 md:grid-cols-3">
          <Pillar
            icon={<ShieldCheck className="size-5" />}
            index="01"
            title="Science-backed purity"
            body="Every ingredient is third-party tested for heavy metals and contaminants to ensure pharmaceutical-grade safety."
          />
          <Pillar
            icon={<Leaf className="size-5" />}
            index="02"
            title="Bioavailable focus"
            body="We use specific molecular forms your body can actually absorb — so no ingredient goes to waste."
          />
          <Pillar
            icon={<Sparkles className="size-5" />}
            index="03"
            title="Whole-body synergy"
            body="Our formulas consider the gut-brain axis, treating root causes rather than temporary symptoms."
          />
        </div>
      </section>

      {/* Testimonials */}
      <section className="bg-[color-mix(in_oklab,var(--secondary)_18%,transparent)]">
        <div className="mx-auto max-w-3xl px-6 py-20">
          <div className="mb-10">
            <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-accent">
              Client stories
            </p>
            <h2 className="text-3xl font-medium tracking-tight md:text-4xl">
              Real restoration journeys.
            </h2>
          </div>
          <div className="space-y-10">
            <Testimonial
              quote="After years of chronic bloating, the Biome protocol changed my daily quality of life within weeks. I feel light again."
              author="Meera R., Mumbai"
            />
            <Testimonial
              quote="The transparency of ingredients won me over. I've never felt more supported in a wellness journey."
              author="Rohan S., Bangalore"
            />
          </div>
        </div>
      </section>

      {/* FAQ preview */}
      <section className="mx-auto max-w-3xl px-6 py-20">
        <h2 className="mb-10 text-center text-2xl font-medium md:text-3xl">Common questions</h2>
        <div className="space-y-3">
          {[
            "How soon will I see results?",
            "Are these products safe during pregnancy?",
            "What is your shipping and returns policy?",
          ].map((q) => (
            <Link
              key={q}
              to="/faq"
              className="flex items-center justify-between rounded-2xl bg-card px-6 py-5 ring-1 ring-border/60 transition-colors hover:bg-muted"
            >
              <span className="text-sm font-medium">{q}</span>
              <span className="text-primary">+</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Newsletter */}
      <section className="bg-[color-mix(in_oklab,var(--primary)_15%,transparent)]">
        <div className="mx-auto max-w-2xl px-6 py-20 text-center">
          <h2 className="text-3xl font-medium tracking-tight md:text-4xl">
            Gut-friendly rituals to your inbox.
          </h2>
          <p className="mx-auto mt-4 max-w-md text-sm text-foreground/70">
            Weekly tips on microbiome health, seasonal protocols, and exclusive shop drops.
          </p>
          <form
            className="mx-auto mt-8 flex max-w-md flex-col gap-3 sm:flex-row"
            onSubmit={(e) => e.preventDefault()}
          >
            <input
              type="email"
              aria-label="Email address for newsletter"
              required
              placeholder="Your email address"
              className="flex-1 rounded-full bg-background px-5 py-3 text-sm ring-1 ring-border outline-none focus:ring-primary"
            />
            <button
              type="submit"
              className="rounded-full bg-foreground px-6 py-3 text-sm font-semibold text-background transition-colors hover:bg-accent"
            >
              Subscribe
            </button>
          </form>
        </div>
      </section>
    </>
  );
}

function TypewriterHeading({
  line1,
  line2Prefix,
  words,
  line3,
}: {
  line1: string;
  line2Prefix: string;
  words: string[];
  line3: string;
}) {
  const fullLabel = `${line1} ${line2Prefix} ${words[0]} ${line3}`;
  const [wordIndex, setWordIndex] = useState(0);
  const [wordShown, setWordShown] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // cycle rotating words
  useEffect(() => {
    if (reducedMotion) return;
    const current = words[wordIndex];
    if (!deleting && wordShown === current) {
      const hold = setTimeout(() => setDeleting(true), 1800);
      return () => clearTimeout(hold);
    }
    if (deleting && wordShown === "") {
      setDeleting(false);
      setWordIndex((i) => (i + 1) % words.length);
      return;
    }
    const t = setTimeout(
      () => {
        if (deleting) {
          setWordShown(current.slice(0, wordShown.length - 1));
        } else {
          setWordShown(current.slice(0, wordShown.length + 1));
        }
      },
      deleting ? 45 : 90,
    );
    return () => clearTimeout(t);
  }, [deleting, wordShown, wordIndex, words, reducedMotion]);

  useEffect(() => {
    if (reducedMotion) setWordShown(words[0]);
  }, [reducedMotion, words]);

  return (
    <h1
      aria-label={fullLabel}
      className="typewriter-heading text-center text-4xl font-medium leading-[1.15] tracking-tight text-foreground md:text-6xl lg:text-7xl"
    >
      <span aria-hidden="true" className="block">
        {line1}
      </span>
      <span aria-hidden="true" className="block">
        {line2Prefix}{" "}
        <span className="typewriter-word">
          <span className="typewriter-word__value">{wordShown}</span>
          {!reducedMotion && (
            <span className="typewriter-cursor" aria-hidden="true" />
          )}
        </span>
      </span>
      <span aria-hidden="true" className="block">
        {line3}
      </span>
    </h1>
  );
}

function HeroSideMark() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute left-2 top-1/2 hidden -translate-y-1/2 flex-col items-center gap-4 xl:flex"
    >
      <span className="h-16 w-px bg-[color-mix(in_oklab,var(--sage)_55%,transparent)]" />
      <span className="grid size-9 place-items-center rounded-full ring-1 ring-[color-mix(in_oklab,var(--sage)_45%,transparent)] text-[var(--sage)]">
        <Leaf className="size-4" />
      </span>
      <span
        className="text-[10px] font-semibold uppercase tracking-[0.35em] text-[color-mix(in_oklab,var(--foreground)_60%,transparent)]"
        style={{ writingMode: "vertical-rl" }}
      >
        Est · Apothecary · Ritual
      </span>
      <span className="h-16 w-px bg-[color-mix(in_oklab,var(--sage)_55%,transparent)]" />
    </div>
  );
}

function Pillar({
  icon,
  index,
  title,
  body,
}: {
  icon: React.ReactNode;
  index: string;
  title: string;
  body: string;
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <span className="grid size-9 place-items-center rounded-full bg-primary/10 text-primary">
          {icon}
        </span>
        <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
          {index}
        </span>
      </div>
      <h3 className="text-lg font-medium">{title}</h3>
      <p className="max-w-[40ch] text-sm leading-relaxed text-muted-foreground">{body}</p>
    </div>
  );
}

function Testimonial({ quote, author }: { quote: string; author: string }) {
  return (
    <blockquote className="border-l-2 border-primary pl-8">
      <p className="text-pretty text-lg italic leading-relaxed text-foreground/90 md:text-xl">
        “{quote}”
      </p>
      <cite className="mt-3 block text-sm font-medium not-italic text-muted-foreground">
        — {author}
      </cite>
    </blockquote>
  );
}
