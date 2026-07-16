import { Link } from "@tanstack/react-router";
import { ShoppingBag, Menu, X, Heart } from "lucide-react";
import { useState } from "react";
import { useCart } from "@/lib/cart";
import { useWishlist } from "@/lib/wishlist";
import { UserMenu } from "@/components/user-menu";
import logo from "@/assets/logo.png";

const navLinks = [
  { to: "/", label: "Home" },
  { to: "/shop", label: "Shop" },
  { to: "/wishlist", label: "Wishlist" },
  { to: "/about", label: "About" },
  { to: "/faq", label: "FAQ" },
  { to: "/contact", label: "Contact" },
] as const;

export function SiteHeader() {
  const { count } = useCart();
  const { count: wishCount } = useWishlist();
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-border/40 bg-gradient-to-b from-background/85 via-background/70 to-background/40 backdrop-blur-xl supports-[backdrop-filter]:bg-gradient-to-b">
      <div className="mx-auto flex h-16 w-full max-w-[1440px] items-center justify-between px-3 sm:px-4 lg:px-6">
        <Link to="/" className="flex items-center gap-2" aria-label="GutGood — home">
          <img
            src={logo}
            alt=""
            width={48}
            height={48}
            className="size-10 rounded-full object-contain md:size-12"
          />
          <span className="font-serif text-xl font-semibold tracking-wide text-foreground md:text-2xl">
            GutGood
          </span>
        </Link>
        <nav className="hidden gap-6 text-sm font-medium text-foreground/75 md:flex lg:gap-8">
          {navLinks.map((l) => (
            <Link
              key={l.to}
              to={l.to}
              className="transition-colors hover:text-primary"
              activeProps={{ className: "text-primary" }}
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-1.5 sm:gap-2">
          <Link
            to="/wishlist"
            aria-label={`Wishlist (${wishCount})`}
            className="relative inline-flex size-9 items-center justify-center rounded-full ring-1 ring-border transition-colors hover:bg-muted"
          >
            <Heart className="size-4" aria-hidden />
            {wishCount > 0 ? (
              <span className="absolute -right-1 -top-1 inline-flex min-w-[18px] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
                {wishCount}
              </span>
            ) : null}
          </Link>
          <Link
            to="/cart"
            className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-medium ring-1 ring-border transition-colors hover:bg-muted"
          >
            <ShoppingBag className="size-4" aria-hidden />
            <span className="hidden sm:inline">Cart</span>
            <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground">
              {count}
            </span>
          </Link>
          <UserMenu />
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="inline-flex size-9 items-center justify-center rounded-full ring-1 ring-border md:hidden"
            aria-label={open ? "Close menu" : "Open menu"}
          >
            {open ? <X className="size-4" /> : <Menu className="size-4" />}
          </button>
        </div>
      </div>
      {open ? (
        <div className="border-t border-border/60 bg-background md:hidden">
          <nav className="mx-auto flex max-w-[1440px] flex-col gap-1 px-4 py-4">
            {navLinks.map((l) => (
              <Link
                key={l.to}
                to={l.to}
                className="rounded-md px-2 py-2 text-sm font-medium text-foreground/80 hover:bg-muted"
                onClick={() => setOpen(false)}
              >
                {l.label}
              </Link>
            ))}
          </nav>
        </div>
      ) : null}
    </header>
  );
}