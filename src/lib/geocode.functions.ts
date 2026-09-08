import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { currentRequest, enforceRateLimit, identityFromRequest } from "./rate-limit.server";

async function limitGeocoding(bucket: string) {
  const request = await currentRequest();
  await enforceRateLimit(
    bucket,
    identityFromRequest(request),
    60,
    3600,
    "Too many address lookups. Please try again shortly.",
  );
}

export const reverseGeocode = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).parse(data),
  )
  .handler(async ({ data }) => {
    await limitGeocoding("geocode_reverse");
    const gKey =
      process.env.GOOGLE_MAPS_API_KEY ||
      process.env.GOOGLE_MAPS_API_KEY_BYO ||
      process.env.GMAPS_KEY;
    if (!gKey) throw new Error("Address lookup is not configured.");

    const res = await fetch(
      `https://maps.googleapis.com/maps/api/geocode/json?latlng=${encodeURIComponent(`${data.lat},${data.lng}`)}&key=${encodeURIComponent(gKey)}`,
    );
    if (!res.ok) {
      console.error("reverse geocode failed", res.status, await res.text());
      throw new Error("Could not look up that location. Please enter the address manually.");
    }
    const json = (await res.json()) as {
      status: string;
      error_message?: string;
      results?: Array<{
        formatted_address?: string;
        address_components?: Array<{ long_name: string; short_name: string; types: string[] }>;
      }>;
    };
    if (json.status !== "OK" || !json.results?.length) {
      console.error("reverse geocode status", json.status, json.error_message);
      throw new Error("Could not look up that location. Please enter the address manually.");
    }
    const top = json.results[0];
    const parts: Record<string, string> = {};
    for (const c of top.address_components ?? []) {
      for (const t of c.types) parts[t] = c.long_name;
    }
    return { formatted: top.formatted_address ?? "", parts };
  });

export const geocodeByPincode = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    z
      .object({
        pincode: z.string().trim().min(3).max(12).regex(/^[A-Za-z0-9 -]+$/),
        country: z.string().trim().max(3).default("IN"),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    await limitGeocoding("geocode_pincode");
    const gKey =
      process.env.GOOGLE_MAPS_API_KEY ||
      process.env.GOOGLE_MAPS_API_KEY_BYO ||
      process.env.GMAPS_KEY;
    if (!gKey) throw new Error("Address lookup is not configured.");
    const components = `postal_code:${data.pincode}|country:${data.country}`;
    const res = await fetch(
      `https://maps.googleapis.com/maps/api/geocode/json?components=${encodeURIComponent(components)}&key=${encodeURIComponent(gKey)}`,
    );
    if (!res.ok) {
      console.error("pincode geocode failed", res.status);
      throw new Error("Could not look up that postcode. Please enter the address manually.");
    }
    const json = (await res.json()) as {
      status: string;
      results?: Array<{
        formatted_address?: string;
        geometry?: { location?: { lat: number; lng: number } };
        address_components?: Array<{ long_name: string; short_name: string; types: string[] }>;
      }>;
    };
    if (json.status !== "OK" || !json.results?.length) {
      return { formatted: "", parts: {} as Record<string, string>, lat: null as number | null, lng: null as number | null };
    }
    const top = json.results[0];
    const parts: Record<string, string> = {};
    for (const c of top.address_components ?? []) {
      for (const t of c.types) parts[t] = c.long_name;
    }
    return {
      formatted: top.formatted_address ?? "",
      parts,
      lat: top.geometry?.location?.lat ?? null,
      lng: top.geometry?.location?.lng ?? null,
    };
  });

