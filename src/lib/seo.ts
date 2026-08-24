import heroImage from "@/assets/hero.jpg?format=webp&quality=82&w=1600";
import { absoluteUrl } from "./site-url";

/** Default social preview image used by pages without their own hero/cover. */
export const SOCIAL_IMAGE_PATH = heroImage;

export function socialImageMeta(image: string = heroImage) {
  const url = absoluteUrl(image);
  return [
    { property: "og:image", content: url },
    { name: "twitter:image", content: url },
  ];
}

export type Crumb = { name: string; path: string };

/** Builds a schema.org BreadcrumbList head script for a page. Home is prepended. */
export function breadcrumbScript(trail: Crumb[]) {
  const items = [{ name: "Home", path: "/" }, ...trail];
  return {
    type: "application/ld+json",
    children: JSON.stringify({
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: items.map((c, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: c.name,
        item: absoluteUrl(c.path),
      })),
    }),
  };
}
