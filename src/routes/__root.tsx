import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { SiteHeader } from "../components/site-header";
import { SiteFooter } from "../components/site-footer";
import { ChatWidget } from "../components/chat-widget";
import { CartProvider } from "../lib/cart";
import { MarketingProvider } from "../lib/marketing";
import { CookieConsent } from "../components/cookie-consent";
import { FirstPurchaseModal } from "../components/first-purchase-modal";
import { PostAuthRedirect } from "../components/post-auth-redirect";
import { ThemeProvider } from "../components/theme-provider";
import { supabase } from "../integrations/supabase/client";
import { SITE_URL, absoluteUrl } from "../lib/site-url";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Wellkynd — Clean Supplements, Probiotics & Everyday Wellness" },
      {
        name: "description",
        content:
          "Clean, lab-tested supplements and teas for digestion, energy, skin and immunity — designed by a certified wellness coach in India.",
      },
      {
        name: "keywords",
        content:
          "probiotics, digestive bitters, magnesium bisglycinate, bloating relief, immunity blend, skin health, energy support, sleep, clean supplements India, natural wellness",
      },
      { name: "author", content: "Wellkynd" },
      { property: "og:title", content: "Wellkynd — Clean Supplements, Probiotics & Everyday Wellness" },
      {
        property: "og:description",
        content:
          "Clean, lab-tested supplements and teas for digestion, energy, skin and immunity — from a certified wellness coach in India.",
      },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "Wellkynd" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "theme-color", content: "#fdf8f3" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;1,500&family=Inter:wght@400;500;600&display=swap",
      },
      { rel: "icon", href: "/favicon.png", type: "image/png" },
    ],
    scripts: [
      { src: "https://checkout.razorpay.com/v1/checkout.js", defer: true },
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "Organization",
          name: "Wellkynd",
          url: SITE_URL,
          logo: absoluteUrl("/favicon.png"),
          description:
            "Clean, lab-tested supplements and teas for digestion, energy, skin and immunity — from a certified wellness coach in India.",
          sameAs: [],
        }),
      },
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "WebSite",
          name: "Wellkynd",
          url: SITE_URL,
          potentialAction: {
            "@type": "SearchAction",
            target: absoluteUrl("/shop?q={search_term_string}"),
            "query-input": "required name=search_term_string",
          },
        }),
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  const supaUrl = (typeof process !== "undefined" ? process.env.APP_SUPABASE_URL || process.env.SUPABASE_URL : "") || "";
  const supaKey = (typeof process !== "undefined" ? process.env.APP_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY : "") || "";
  // Escape characters that could break out of the <script> block.
  const cfg = JSON.stringify({ url: supaUrl, key: supaKey })
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('wellkynd-theme');var d=t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);document.documentElement.style.colorScheme=d?'dark':'light';var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content',d?'#18211b':'#fdf8f3')}catch(e){}})();`,
          }}
        />
        <script dangerouslySetInnerHTML={{ __html: `window.__SUPABASE_CONFIG__=${cfg};` }} />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <MarketingProvider>
          <CartProvider>
            <div className="flex min-h-screen flex-col bg-background text-foreground">
              <SiteHeader />
              <main className="flex-1">
                {/* Required: nested routes render here. */}
                <Outlet />
              </main>
              <SiteFooter />
              <ChatWidget />
              <CookieConsent />
              <FirstPurchaseModal />
              <PostAuthRedirect />
              <AuthStateSync />
            </div>
          </CartProvider>
        </MarketingProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

function AuthStateSync() {
  const router = useRouter();
  const queryClient = useQueryClient();
  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      router.invalidate();
      if (event !== "SIGNED_OUT") queryClient.invalidateQueries();
    });
    return () => sub.subscription.unsubscribe();
  }, [router, queryClient]);
  return null;
}
