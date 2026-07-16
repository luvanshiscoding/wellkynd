import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Leaf, ShieldCheck, Sparkles, BadgeCheck, Truck, Lock } from "lucide-react";
import { useEffect, useState } from "react";
import heroImage from "@/assets/hero.jpg?format=webp&quality=82&w=1600";

import { ProductCard } from "@/components/product-card";
import { products } from "@/lib/products";
import { useEffectiveProducts } from "@/lib/effective-products";
import { Marquee } from "@/components/magicui/marquee";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "GutGood — Gut Health Supplements, Probiotics & Digestive Teas" },
      {
        name: "description",
        content:
          "Shop clean, lab-tested probiotics, digestive bitters, teas and immunity blends from GutGood — small-batch gut health supplements from a certified coach in India.",
      },
      { property: "og:title", content: "GutGood — Gut Health Supplements, Probiotics & Digestive Teas" },
      {
        property: "og:description",
        content:
          "Clean, lab-tested probiotics, digestive bitters, teas and immunity blends — small-batch gut health from a certified coach in India.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://thrive-wares.lovable.app/" },
      { property: "og:image", content: `https://thrive-wares.lovable.app${heroImage}` },
      { name: "twitter:image", content: `https://thrive-wares.lovable.app${heroImage}` },
    ],
    links: [
      { rel: "canonical", href: "https://thrive-wares.lovable.app/" },
      { rel: "preload", as: "image", href: heroImage, fetchpriority: "high" },
    ],
  }),
  component: Index,
});

function Index() {
  const effective = useEffectiveProducts();
  const source = effective.length ? effective : products;
  const featured = source.filter((p) => p.featured);
  const bestSellers = source.filter((p) => p.bestSeller);
  // Prefer admin-picked featured; fall back to bestsellers so the section is never empty.
  const showcase = (featured.length ? featured : bestSellers).slice(0, 4);
  return (
    <>
      {/* Hero */}
      <section className="mx-auto w-full max-w-7xl px-4 pt-4 sm:px-6 md:pt-6 lg:px-8">
        <div className="relative isolate overflow-hidden rounded-3xl ring-1 ring-border/60 shadow-sm">
          <HeroSideMark />
          <img
            src={heroImage}
            alt="Curated wellness products arranged on warm linen"
            width={1600}
            height={1408}
            fetchPriority="high"
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-background/60 via-background/40 to-background/70"
          />
          <div className="relative z-10 mx-auto flex min-h-[44vh] w-full items-center justify-center px-4 py-10 sm:px-6 md:min-h-[50vh] md:py-14 lg:px-8">
            <div className="w-full max-w-3xl space-y-5 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
              Fitness · Skin · Makeup · Gut · Everyday Wellness
            </p>
            <TypewriterHeading
              linePrefix="Better body"
              words={["fitness", "skin", "beauty", "gut", "energy"]}
              lineSuffix="starts with products you can trust."
            />
            <p className="mx-auto max-w-[52ch] text-pretty text-sm text-foreground/90 md:text-base">
              A curated store for your whole body — fitness essentials, health
              supplements, skincare, makeup, gut care and more, all in one place.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link
                to="/shop"
                className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-[var(--bark)]"
              >
                Shop the Collection <ArrowRight className="size-4" />
              </Link>
            </div>
            </div>
          </div>
        </div>
      </section>

      {/* Trust badges */}
      <section className="mx-auto w-full max-w-7xl px-4 pt-4 sm:px-6 lg:px-8">
        <ul className="grid grid-cols-3 gap-2 rounded-2xl bg-card px-3 py-3 ring-1 ring-border/60 md:gap-4 md:px-6 md:py-4">
          {[
            { icon: <BadgeCheck className="size-4 md:size-5" />, label: "100% Authentic" },
            { icon: <Truck className="size-4 md:size-5" />, label: "Fast Shipping" },
            { icon: <Lock className="size-4 md:size-5" />, label: "Secure Payments" },
          ].map((b) => (
            <li key={b.label} className="flex flex-col items-center gap-1 text-center md:flex-row md:justify-center md:gap-2">
              <span className="grid size-8 place-items-center rounded-full bg-primary/10 text-primary md:size-9">
                {b.icon}
              </span>
              <span className="text-[11px] font-medium text-foreground md:text-sm">{b.label}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Best sellers */}
      <section className="mx-auto max-w-7xl px-4 py-4 md:px-6 md:py-5">
        <div className="mb-3 flex items-end justify-between">
          <h2 className="text-lg font-medium tracking-tight md:text-xl">Featured Products</h2>
          <Link
            to="/shop"
            className="border-b border-border pb-0.5 text-[11px] font-medium text-foreground hover:border-primary hover:text-primary"
          >
            View all products
          </Link>
        </div>
        <div className="grid grid-cols-3 gap-2.5 md:grid-cols-4 md:gap-3">
          {showcase.map((p, i) => (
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
            title="Tested and clean"
            body="Every ingredient is lab-tested for heavy metals and contaminants — so you know exactly what's inside."
          />
          <Pillar
            icon={<Leaf className="size-5" />}
            index="02"
            title="Easy to absorb"
            body="We choose forms your body can actually use, so nothing you take goes to waste."
          />
          <Pillar
            icon={<Sparkles className="size-5" />}
            index="03"
            title="Made to work together"
            body="Our formulas support the gut, mind and mood together — helping the cause, not just the symptom."
          />
        </div>
      </section>

      {/* Testimonials */}
      <section className="bg-[color-mix(in_oklab,var(--secondary)_18%,transparent)]">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <div className="mb-10 text-center">
            <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-accent">
              Client stories
            </p>
            <h2 className="text-3xl font-medium tracking-tight md:text-4xl">
              Real gut health journeys.
            </h2>
          </div>
          <ReviewsMarquee />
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
            Gut-friendly tips to your inbox.
          </h2>
          <p className="mx-auto mt-4 max-w-md text-sm text-foreground/70">
            Weekly tips for a happy gut, seasonal routines, and first looks at new drops.
          </p>
          <NewsletterForm />
        </div>
      </section>
    </>
  );
}

function NewsletterForm() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [showPopup, setShowPopup] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setStatus("error");
      setMessage("Please enter a valid email address.");
      setShowPopup(true);
      return;
    }
    setStatus("loading");
    setMessage(null);
    try {
      const { error } = await supabase
        .from("newsletter_subscribers" as never)
        .insert({ email: trimmed, source: "homepage" } as never);
      if (error && (error as { code?: string }).code !== "23505") {
        throw error;
      }
      setStatus("success");
      setMessage(
        error
          ? "You're already on the list — thanks for the love!"
          : "You're in! We'll send gut-friendly tips and first looks at new drops.",
      );
      setEmail("");
      setShowPopup(true);
    } catch (err) {
      setStatus("error");
      setMessage(
        err instanceof Error ? err.message : "Something went wrong. Please try again.",
      );
      setShowPopup(true);
    }
  }

  return (
    <>
      <form
        className="mx-auto mt-8 flex max-w-md flex-col gap-3 sm:flex-row"
        onSubmit={onSubmit}
      >
        <input
          type="email"
          aria-label="Email address for newsletter"
          required
          placeholder="Your email address"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={status === "loading"}
          className="flex-1 rounded-full bg-background px-5 py-3 text-sm ring-1 ring-border outline-none focus:ring-primary disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={status === "loading"}
          className="rounded-full bg-foreground px-6 py-3 text-sm font-semibold text-background transition-colors hover:bg-accent disabled:opacity-60"
        >
          {status === "loading" ? "Subscribing…" : "Subscribe"}
        </button>
      </form>

      {showPopup && message ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 px-4 backdrop-blur-sm"
          onClick={() => setShowPopup(false)}
        >
          <div
            className="relative w-full max-w-sm rounded-2xl bg-background p-6 text-center shadow-xl ring-1 ring-border"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={cn(
                "mx-auto mb-3 flex size-12 items-center justify-center rounded-full",
                status === "success"
                  ? "bg-[color-mix(in_oklab,var(--primary)_20%,transparent)] text-primary"
                  : "bg-destructive/15 text-destructive",
              )}
              aria-hidden
            >
              {status === "success" ? (
                <Sparkles className="size-6" />
              ) : (
                <span className="text-xl font-semibold">!</span>
              )}
            </div>
            <h3 className="text-lg font-medium">
              {status === "success" ? "Welcome to GutGood" : "Couldn't subscribe"}
            </h3>
            <p className="mt-2 text-sm text-foreground/70">{message}</p>
            <button
              type="button"
              onClick={() => setShowPopup(false)}
              className="mt-5 inline-flex rounded-full bg-foreground px-5 py-2 text-sm font-semibold text-background transition-opacity hover:opacity-90"
            >
              Close
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}

function TypewriterHeading({
  linePrefix,
  words,
  lineSuffix,
}: {
  linePrefix: string;
  words: string[];
  lineSuffix: string;
}) {
  const fullLabel = `${linePrefix} ${words[0]} ${lineSuffix}`;
  const [wordIndex, setWordIndex] = useState(0);
  const [wordShown, setWordShown] = useState("");
  const [deleting, setDeleting] = useState(false);

  // cycle rotating words
  useEffect(() => {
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
  }, [deleting, wordShown, wordIndex, words]);

  return (
    <h1
      aria-label={fullLabel}
      className="typewriter-heading text-center text-4xl font-medium leading-[1.1] tracking-tight text-foreground md:text-5xl lg:text-6xl"
    >
      <span aria-hidden="true" className="block">
        {linePrefix}{" "}
        <span className="typewriter-word">
          <span className="typewriter-word__value">{wordShown}</span>
          <span className="typewriter-cursor" aria-hidden="true" />
        </span>
      </span>
      <span aria-hidden="true" className="block">
        {lineSuffix}
      </span>
    </h1>
  );
}

function HeroSideMark() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute left-0 top-1/2 hidden -translate-y-1/2 flex-col items-center gap-3 xl:flex"
    >
      <span className="h-10 w-px bg-[color-mix(in_oklab,var(--sage)_55%,transparent)]" />
      <span className="grid size-8 place-items-center rounded-full ring-1 ring-[color-mix(in_oklab,var(--sage)_45%,transparent)] text-[var(--sage)]">
        <Leaf className="size-4" />
      </span>
      <span
        className="text-[10px] font-semibold uppercase tracking-[0.35em] text-[color-mix(in_oklab,var(--foreground)_60%,transparent)]"
        style={{ writingMode: "vertical-rl" }}
      >
        Clean · Simple · Trusted
      </span>
      <span className="h-10 w-px bg-[color-mix(in_oklab,var(--sage)_55%,transparent)]" />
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

const reviews = [
  {
    name: "Meera R.",
    username: "Mumbai",
    body: "After years of daily bloating, the Biome routine changed how I feel within weeks. I feel light again.",
    img: "https://avatar.vercel.sh/meera",
  },
  {
    name: "Rohan S.",
    username: "Bangalore",
    body: "I love that I can actually understand what's in each bottle. I've never felt more taken care of.",
    img: "https://avatar.vercel.sh/rohan",
  },
  {
    name: "Ananya K.",
    username: "Delhi",
    body: "The digestive bitters before meals are a game changer. No more heaviness after dinner.",
    img: "https://avatar.vercel.sh/ananya",
  },
  {
    name: "Kabir M.",
    username: "Pune",
    body: "Punita's coaching plus the daily probiotic sorted out months of irregular digestion.",
    img: "https://avatar.vercel.sh/kabir",
  },
  {
    name: "Ishita P.",
    username: "Hyderabad",
    body: "Simple to follow, gentle on the stomach, and I actually stuck with it. My gut feels calmer.",
    img: "https://avatar.vercel.sh/ishita",
  },
  {
    name: "Arjun V.",
    username: "Chennai",
    body: "Bloating dropped within two weeks. Love that it's clean, tested, and made in small batches.",
    img: "https://avatar.vercel.sh/arjun",
  },
  {
    name: "Sneha T.",
    username: "Kolkata",
    body: "The gut-calm tea has become my nightly routine. Better sleep, better mornings.",
    img: "https://avatar.vercel.sh/sneha",
  },
  {
    name: "Vikram J.",
    username: "Jaipur",
    body: "Finally supplements that don't feel like marketing. Straightforward, and they work.",
    img: "https://avatar.vercel.sh/vikram",
  },
];

const firstRow = reviews.slice(0, reviews.length / 2);
const secondRow = reviews.slice(reviews.length / 2);

function ReviewCard({
  img,
  name,
  username,
  body,
}: {
  img: string;
  name: string;
  username: string;
  body: string;
}) {
  return (
    <figure
      className={cn(
        "relative w-72 cursor-pointer overflow-hidden rounded-2xl border border-border/60 bg-card p-5",
        "transition-colors hover:bg-muted",
      )}
    >
      <div className="flex flex-row items-center gap-3">
        <img
          className="rounded-full"
          width="36"
          height="36"
          alt={name}
          loading="lazy"
          decoding="async"
          src={img}
        />
        <div className="flex flex-col">
          <figcaption className="text-sm font-medium text-foreground">{name}</figcaption>
          <p className="text-xs font-medium text-muted-foreground">{username}</p>
        </div>
      </div>
      <blockquote className="mt-3 text-sm leading-relaxed text-foreground/85">{body}</blockquote>
    </figure>
  );
}

function ReviewsMarquee() {
  return (
    <div className="relative flex w-full flex-col items-center justify-center gap-4 overflow-hidden">
      <Marquee pauseOnHover className="[--duration:45s]">
        {firstRow.map((r) => (
          <ReviewCard key={r.username} {...r} />
        ))}
      </Marquee>
      <Marquee reverse pauseOnHover className="[--duration:45s]">
        {secondRow.map((r) => (
          <ReviewCard key={r.username} {...r} />
        ))}
      </Marquee>
      <div className="pointer-events-none absolute inset-y-0 left-0 w-1/6 bg-gradient-to-r from-[color-mix(in_oklab,var(--secondary)_18%,var(--background))] to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-1/6 bg-gradient-to-l from-[color-mix(in_oklab,var(--secondary)_18%,var(--background))] to-transparent" />
    </div>
  );
}
