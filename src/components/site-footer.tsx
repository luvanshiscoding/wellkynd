import { Link } from "@tanstack/react-router";
import logo from "@/assets/logo.png";

export function SiteFooter() {
  return (
    <footer className="border-t border-border/60 bg-background">
      <div className="mx-auto max-w-7xl px-6 py-16">
        <div className="flex flex-col justify-between gap-12 md:flex-row">
          <div className="max-w-xs space-y-4">
            <div className="flex items-center gap-3">
              <img
                src={logo}
                alt=""
                width={56}
                height={56}
                loading="lazy"
                className="size-14 rounded-full object-contain"
              />
              <p
                className="text-4xl leading-none"
                style={{
                  fontFamily: '"Fraunces", "Cormorant Garamond", serif',
                  fontWeight: 600,
                  fontStyle: "italic",
                  color: "#2E332B",
                  letterSpacing: "-0.01em",
                }}
              >
                GutGood
              </p>
            </div>
            <p className="text-sm text-muted-foreground">
              Nurturing your inner garden for vitality and longevity — through science-backed
              apothecary staples and coaching.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-10 sm:grid-cols-3">
            <FooterCol
              title="Shop"
              links={[
                { to: "/shop", label: "All Products" },
                { to: "/shop", label: "Best Sellers" },
                { to: "/shop", label: "Health Goals" },
              ]}
            />
            <FooterCol
              title="Support"
              links={[
                { to: "/contact", label: "Contact" },
                { to: "/faq", label: "FAQ" },
                { to: "/shipping", label: "Shipping" },
                { to: "/refund", label: "Refund" },
              ]}
            />
            <FooterCol
              title="Company"
              links={[
                { to: "/about", label: "About" },
                { to: "/privacy", label: "Privacy" },
                { to: "/terms", label: "Terms" },
              ]}
            />
          </div>
        </div>
        <div className="mt-12 flex flex-col items-center justify-between gap-3 border-t border-border/60 pt-6 text-xs uppercase tracking-widest text-muted-foreground md:flex-row">
          <p>© {new Date().getFullYear()} GutGood. All rights reserved.</p>
          <p>India · INR ₹</p>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({
  title,
  links,
}: {
  title: string;
  links: Array<{ to: string; label: string }>;
}) {
  return (
    <div className="space-y-4">
      <p className="text-xs font-semibold uppercase tracking-widest text-accent">{title}</p>
      <ul className="space-y-2 text-sm text-foreground/75">
        {links.map((l) => (
          <li key={`${title}-${l.label}`}>
            <Link to={l.to} className="transition-colors hover:text-primary">
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}