// Responsive, modern-format sources for every product photo.
// imagetools generates AVIF + WebP variants at build time so browsers only
// download the smallest file that fits the slot they are rendered in.
import biomeAvif from "@/assets/product-biome.jpg?format=avif&quality=52&w=240;360;480;720;900&as=srcset";
import biomeWebp from "@/assets/product-biome.jpg?format=webp&quality=72&w=240;360;480;720;900&as=srcset";
import bittersAvif from "@/assets/product-bitters.jpg?format=avif&quality=52&w=240;360;480;720;900&as=srcset";
import bittersWebp from "@/assets/product-bitters.jpg?format=webp&quality=72&w=240;360;480;720;900&as=srcset";
import clayAvif from "@/assets/product-clay.jpg?format=avif&quality=52&w=240;360;480;720;900&as=srcset";
import clayWebp from "@/assets/product-clay.jpg?format=webp&quality=72&w=240;360;480;720;900&as=srcset";
import magnesiumAvif from "@/assets/product-magnesium.jpg?format=avif&quality=52&w=240;360;480;720;900&as=srcset";
import magnesiumWebp from "@/assets/product-magnesium.jpg?format=webp&quality=72&w=240;360;480;720;900&as=srcset";
import teaAvif from "@/assets/product-tea.jpg?format=avif&quality=52&w=240;360;480;720;900&as=srcset";
import teaWebp from "@/assets/product-tea.jpg?format=webp&quality=72&w=240;360;480;720;900&as=srcset";
import immunityAvif from "@/assets/product-immunity.jpg?format=avif&quality=52&w=240;360;480;720;900&as=srcset";
import immunityWebp from "@/assets/product-immunity.jpg?format=webp&quality=72&w=240;360;480;720;900&as=srcset";

export type ImageSources = { avif: string; webp: string };

export const productImageSources: Record<string, ImageSources> = {
  "advanced-biome-support": { avif: biomeAvif, webp: biomeWebp },
  "digestive-bitters": { avif: bittersAvif, webp: bittersWebp },
  "vital-cleanse-clay": { avif: clayAvif, webp: clayWebp },
  "nightly-bloom-magnesium": { avif: magnesiumAvif, webp: magnesiumWebp },
  "soothe-flow-tea": { avif: teaAvif, webp: teaWebp },
  "immunity-elixir": { avif: immunityAvif, webp: immunityWebp },
};

export function getProductImageSources(slug: string): ImageSources | undefined {
  return productImageSources[slug];
}
