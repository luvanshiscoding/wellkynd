import { Link } from "@tanstack/react-router";
import { ShoppingBag, Menu, X, Heart } from "lucide-react";
import { useState } from "react";
import { useCart } from "@/lib/cart";
import { UserMenu } from "@/components/user-menu";
import { useWishlistSlugs } from "@/components/wishlist-button";
import { ThemeToggle } from "@/components/theme-toggle";
import logo from "@/assets/logo.png?format=webp&quality=85&w=96";

const navLinks = [
  { to: "/", label: "Home" },
  { to: "/shop", label: "Shop" },
  { to: "/about", label: "About" },
  { to: "/faq", label: "FAQ" },
  { to: "/contact", label: "Contact" },
] as const;

export function SiteHeader() {
  const { count } = useCart();
  const { data: wishlistSlugs } = useWishlistSlugs();
  const wishlistCount = wishlistSlugs?.length ?? 0;
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-border/40 bg-gradient-to-b from-background/85 via-background/70 to-background/40 backdrop-blur-xl supports-[backdrop-filter]:bg-gradient-to-b">
      <div className="flex h-16 w-full items-center justify-between px-4 sm:px-6 lg:px-10">
        <Link to="/" className="flex items-center gap-2" aria-label="Wellkynd — home">
          <img
            src={logo}
            alt=""
            width={48}
            height={48}
            decoding="async"
            fetchPriority="high"
            className="size-10 rounded-full object-contain md:size-12"
          />
          <span className="hidden font-serif text-xl font-semibold tracking-wide text-foreground min-[430px]:inline md:text-2xl">
            Wellkynd
          </span>
        </Link>
        <nav className="hidden gap-8 text-sm font-medium text-foreground/75 md:flex">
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
          <ThemeToggle />
          <Link
            to="/wishlist"
            aria-label="Wishlist"
            title="Wishlist"
            className="relative inline-flex size-9 items-center justify-center rounded-full ring-1 ring-border transition-colors hover:bg-muted"
            activeProps={{ className: "text-primary" }}
          >
            <Heart className="size-4" aria-hidden />
            {wishlistCount > 0 ? (
              <span className="absolute -right-1 -top-1 inline-flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-4 text-primary-foreground">
                {wishlistCount}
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
          <nav className="flex w-full flex-col gap-1 px-4 py-4 sm:px-6 lg:px-10">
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
            <Link
              to="/wishlist"
              className="rounded-md px-2 py-2 text-sm font-medium text-foreground/80 hover:bg-muted"
              onClick={() => setOpen(false)}
            >
              Wishlist
            </Link>
          </nav>
        </div>
      ) : null}
    </header>
  );
}