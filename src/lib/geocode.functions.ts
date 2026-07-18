import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const reverseGeocode = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    z.object({ lat: z.number(), lng: z.number() }).parse(data),
  )
  .handler(async ({ data }) => {
    const gKey = process.env.GOOGLE_MAPS_API_KEY;
    if (!gKey) throw new Error("Google Maps not configured");

    const res = await fetch(
      `https://maps.googleapis.com/maps/api/geocode/json?latlng=${encodeURIComponent(`${data.lat},${data.lng}`)}&key=${encodeURIComponent(gKey)}`,
    );
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Geocoding failed [${res.status}]: ${body}`);
    }
    const json = (await res.json()) as {
      status: string;
      results?: Array<{
        formatted_address?: string;
        address_components?: Array<{ long_name: string; short_name: string; types: string[] }>;
      }>;
    };
    if (json.status !== "OK" || !json.results?.length) {
      return { formatted: "", parts: {} as Record<string, string> };
    }
    const top = json.results[0];
    const parts: Record<string, string> = {};
    for (const c of top.address_components ?? []) {
      for (const t of c.types) parts[t] = c.long_name;
    }
    return { formatted: top.formatted_address ?? "", parts };
  });
