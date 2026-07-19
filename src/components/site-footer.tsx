import { Link } from "@tanstack/react-router";
import logo from "@/assets/logo.png?format=webp&quality=85&w=96";

export function SiteFooter() {
  return (
    <footer className="border-t border-border/60 bg-background">
      <div className="mx-auto max-w-7xl px-6 py-16">
        <div className="flex flex-col justify-between gap-12 md:flex-row">
          <div className="max-w-xs space-y-4">
            <div className="flex items-center gap-2">
              <img
                src={logo}
                alt=""
                width={44}
                height={44}
                loading="lazy"
                className="size-11 rounded-full object-contain"
              />
              <p className="font-serif text-xl font-semibold tracking-wide text-foreground md:text-2xl">
                Wellkynd
              </p>
            </div>
            <p className="text-sm text-muted-foreground">
              Clean, lab-tested supplements and teas for digestion, energy, skin and immunity — so
              you feel good in your body again.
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
          <p>© {new Date().getFullYear()} Wellkynd. All rights reserved.</p>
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