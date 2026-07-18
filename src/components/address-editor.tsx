import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { MapPin, LocateFixed } from "lucide-react";
import { reverseGeocode, geocodeByPincode } from "@/lib/geocode.functions";
import {
  type Address,
  type AddressBookEntry,
  type LocalParts,
  EMPTY_ADDRESS,
  EMPTY_PARTS,
  extractVerifiedGoogleAddress,
  parseAddressToParts,
  composeAddress,
  summarizeAddress,
} from "@/lib/addresses";
import { COUNTRIES, INDIAN_CITIES_BY_STATE, INDIAN_STATES, countryNameToCode } from "@/lib/regions";

declare global {
  interface Window {
    google?: any;
    initGoogleMapsAddress?: () => void;
  }
}

type Props = {
  initial?: Partial<AddressBookEntry> | null;
  defaults?: { full_name?: string; phone?: string };
  onSave: (a: Address & { latitude: number | null; longitude: number | null; label: string; is_default?: boolean }) => Promise<void>;
  onCancel?: () => void;
  saveLabel?: string;
};

const LABEL_OPTIONS = ["Home", "Work", "Other"];

export function AddressEditor({ initial, defaults, onSave, onCancel, saveLabel }: Props) {
  const doReverseGeocode = useServerFn(reverseGeocode);
  const doPincodeGeocode = useServerFn(geocodeByPincode);

  const seedFullName = initial?.full_name || defaults?.full_name || "";
  const seedPhone = initial?.phone || defaults?.phone || "";

  const [address, setAddress] = useState<Address>({
    ...EMPTY_ADDRESS,
    ...(initial ?? {}),
    full_name: seedFullName,
    phone: seedPhone,
  } as Address);
  const [parts, setParts] = useState<LocalParts>(
    initial ? parseAddressToParts(initial as Address) : EMPTY_PARTS,
  );
  const [label, setLabel] = useState<string>((initial?.label as string) || "Home");
  const [customLabel, setCustomLabel] = useState<string>(
    initial?.label && !LABEL_OPTIONS.includes(initial.label) ? initial.label : "",
  );
  const [isDefault, setIsDefault] = useState<boolean>(Boolean(initial?.is_default));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mapNote, setMapNote] = useState<string>(initial ? summarizeAddress(initial as Address) : "");
  const [locating, setLocating] = useState(false);
  const [mapsReady, setMapsReady] = useState(false);

  const acRef = useRef<HTMLDivElement | null>(null);
  const mapDivRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<any>(null);
  const markerRef = useRef<any>(null);

  // Load Maps JS + Places
  useEffect(() => {
    const key = import.meta.env.VITE_GOOGLE_MAPS_BROWSER_KEY as string | undefined;
    const tracking = import.meta.env.VITE_GOOGLE_MAPS_TRACKING_ID as string | undefined;
    if (!key) return;
    if (window.google?.maps?.importLibrary) {
      setMapsReady(true);
      return;
    }
    if (document.getElementById("gmaps-js")) return;
    window.initGoogleMapsAddress = () => setMapsReady(true);
    const s = document.createElement("script");
    s.id = "gmaps-js";
    s.async = true;
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
      key,
    )}&libraries=places&loading=async&callback=initGoogleMapsAddress${
      tracking ? `&channel=${encodeURIComponent(tracking)}` : ""
    }`;
    document.head.appendChild(s);
  }, []);

  const applyResolvedAddress = useCallback((gp: Record<string, string>, formatted: string) => {
    const resolved = extractVerifiedGoogleAddress(gp);
    setParts((p) => ({ ...p, area: resolved.area || p.area }));
    setAddress((a) => ({
      ...a,
      city: resolved.city || a.city,
      state: resolved.state || a.state,
      postal_code: resolved.postal_code || a.postal_code,
      country: resolved.country || a.country,
    }));
    setMapNote(formatted);
  }, []);

  const reverseGeocodeInBrowser = useCallback(async (lat: number, lng: number) => {
    if (!window.google?.maps?.importLibrary) return false;

    const { Geocoder } = await window.google.maps.importLibrary("geocoding");
    const response = await new Geocoder().geocode({ location: { lat, lng } });
    const result = response.results?.[0];
    if (!result) return false;

    const gp: Record<string, string> = {};
    for (const component of result.address_components ?? []) {
      for (const type of component.types ?? []) {
        gp[type] = component.long_name ?? component.short_name ?? "";
      }
    }
    applyResolvedAddress(gp, result.formatted_address ?? "");
    return Object.keys(gp).length > 0;
  }, [applyResolvedAddress]);

  const applyReverse = useCallback(
    async (lat: number, lng: number, fallbackFormatted = "") => {
      setAddress((a) => ({ ...a, latitude: lat, longitude: lng }));
      let serverError: unknown = null;
      try {
        const r = await doReverseGeocode({ data: { lat, lng } });
        if (r.parts && Object.keys(r.parts).length > 0) {
          applyResolvedAddress(r.parts, r.formatted || fallbackFormatted);
          return true;
        }
      } catch (err) {
        console.warn("reverse geocode failed", err);
        serverError = err;
      }
      try {
        if (await reverseGeocodeInBrowser(lat, lng)) return true;
      } catch (browserError) {
        console.warn("browser reverse geocode failed", browserError);
      }
      if (fallbackFormatted) setMapNote(fallbackFormatted);
      if (serverError instanceof Error) throw serverError;
      return false;
    },
    [applyResolvedAddress, doReverseGeocode, reverseGeocodeInBrowser],
  );

  // Mount autocomplete
  useEffect(() => {
    if (!mapsReady || !acRef.current) return;
    let el: any;
    let cancelled = false;
    (async () => {
      try {
        const places = await window.google.maps.importLibrary("places");
        if (cancelled || !acRef.current) return;
        el = new places.PlaceAutocompleteElement();
        el.style.width = "100%";
        acRef.current.innerHTML = "";
        acRef.current.appendChild(el);
        el.addEventListener("gmp-select", async (e: any) => {
          const placeRaw = e?.placePrediction?.toPlace?.() ?? e?.place;
          if (!placeRaw) return;
          await placeRaw.fetchFields({ fields: ["addressComponents", "formattedAddress", "location"] });
          const gp: Record<string, string> = {};
          for (const c of placeRaw.addressComponents ?? []) {
            for (const t of c.types ?? []) gp[t] = c.longText ?? c.shortText ?? "";
          }
          const formatted = placeRaw.formattedAddress ?? "";
          const loc = placeRaw.location;
          if (loc) {
            const lat = typeof loc.lat === "function" ? loc.lat() : loc.lat;
            const lng = typeof loc.lng === "function" ? loc.lng() : loc.lng;
            const pos = { lat, lng };
            if (mapRef.current && markerRef.current) {
              mapRef.current.setCenter(pos);
              mapRef.current.setZoom(17);
              markerRef.current.setPosition(pos);
            }
            setAddress((a) => ({ ...a, latitude: lat, longitude: lng }));
            applyResolvedAddress(gp, formatted);
          } else {
            applyResolvedAddress(gp, formatted);
          }
        });
      } catch (err) {
        console.warn("Google Maps autocomplete failed", err);
      }
    })();
    return () => {
      cancelled = true;
      if (el && el.parentNode) el.parentNode.removeChild(el);
    };
  }, [mapsReady, applyResolvedAddress]);

  // Init map
  useEffect(() => {
    if (!mapsReady || !mapDivRef.current || mapRef.current) return;
    let cancelled = false;
    (async () => {
      try {
        const mapsLib: any = await window.google.maps.importLibrary("maps");
        if (cancelled || !mapDivRef.current) return;
        const hasInitial = address.latitude != null && address.longitude != null;
        const start = hasInitial
          ? { lat: address.latitude as number, lng: address.longitude as number }
          : { lat: 20.5937, lng: 78.9629 };
        const map = new mapsLib.Map(mapDivRef.current, {
          center: start,
          zoom: hasInitial ? 17 : 5,
          disableDefaultUI: true,
          zoomControl: true,
          clickableIcons: false,
        });
        const marker = new window.google.maps.Marker({ position: start, map, draggable: true });
        mapRef.current = map;
        markerRef.current = marker;

        marker.addListener("dragend", () => {
          const p = marker.getPosition();
          if (p) void applyReverse(p.lat(), p.lng());
        });
        map.addListener("click", (e: any) => {
          if (!e.latLng) return;
          marker.setPosition(e.latLng);
          void applyReverse(e.latLng.lat(), e.latLng.lng());
        });
      } catch (err) {
        console.warn("Map init failed", err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mapsReady, applyReverse, address.latitude, address.longitude]);

  function useMyLocation() {
    if (!navigator.geolocation) {
      setError("Location isn't available in this browser.");
      return;
    }
    setError(null);
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        if (mapRef.current && markerRef.current) {
          mapRef.current.setCenter(p);
          mapRef.current.setZoom(17);
          markerRef.current.setPosition(p);
        }
        try {
          const filled = await applyReverse(p.lat, p.lng);
          setError(filled ? null : "Google Maps didn't return an address for this spot. Move the pin slightly and try again, or fill the fields manually.");
        } catch (err) {
          console.warn(err);
          const msg = err instanceof Error ? err.message : String(err);
          if (/enable Billing/i.test(msg)) {
            setError("Google Maps rejected the request because billing isn't enabled on the Google Cloud project. Enable billing at https://console.cloud.google.com/project/_/billing/enable and try again. You can still enter the address manually.");
          } else if (/REQUEST_DENIED|API key|referer/i.test(msg)) {
            setError("Google Maps rejected the server key (" + msg + "). Check your GMAPS_KEY restrictions — Application restrictions must be 'None' and Geocoding API must be enabled.");
          } else {
            setError(msg || "Couldn't autofill this location. Please try again.");
          }
        }
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        setError(
          err.code === err.PERMISSION_DENIED
            ? "Location permission denied. You can still search, drag the pin, or type your address manually."
            : "Couldn't fetch your location. You can enter the address manually.",
        );
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  // Verify that postal code actually matches selected city/state/country before saving.
  async function verifyPincode(): Promise<string | null> {
    const cc = countryNameToCode(address.country);
    const clean = address.postal_code.trim();
    if (!clean) return "Please enter a postal code.";
    if (cc === "IN" && !/^\d{6}$/.test(clean)) return "Indian PIN codes must be 6 digits.";
    try {
      const r = await doPincodeGeocode({ data: { pincode: clean, country: cc } });
      if (!r.parts || Object.keys(r.parts).length === 0) {
        return "That postal code doesn't match any known location. Please check it.";
      }
      const resolved = extractVerifiedGoogleAddress(r.parts);
      const norm = (s: string) =>
        s
          .trim()
          .toLowerCase()
          .replace(/\b(national capital territory of|state of|union territory of|ut of|nct of|nct)\b/g, "")
          .replace(/[^a-z0-9]+/g, " ")
          .trim();
      const stateMatches = (a: string, b: string) => {
        const na = norm(a);
        const nb = norm(b);
        if (!na || !nb) return true;
        return na === nb || na.includes(nb) || nb.includes(na);
      };
      if (resolved.country && norm(resolved.country) !== norm(address.country)) {
        return `Postal code ${clean} belongs to ${resolved.country}, not ${address.country}.`;
      }
      if (cc === "IN" && resolved.state && !stateMatches(resolved.state, address.state)) {
        return `Postal code ${clean} is in ${resolved.state}, not ${address.state}. Please correct the state or the PIN.`;
      }
      // Persist the resolved lat/lng so the saved address is geocoded.
      if (r.lat != null && r.lng != null && (address.latitude == null || address.longitude == null)) {
        setAddress((a) => ({ ...a, latitude: r.lat ?? a.latitude, longitude: r.lng ?? a.longitude }));
      }
      return null;
    } catch (err) {
      console.warn("pincode verify failed", err);
      return err instanceof Error ? err.message : "Couldn't verify postal code. Please try again.";
    }
  }


  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!parts.house_no.trim()) {
      setError("Please enter your flat / house no / building name.");
      return;
    }
    if (
      !parts.area.trim() ||
      !address.city.trim() ||
      !address.state.trim() ||
      !address.postal_code.trim() ||
      !address.country.trim()
    ) {
      setError("Please fill area, city, state, PIN, and country.");
      return;
    }
    if (!address.full_name.trim() || !address.phone.trim()) {
      setError("Recipient name and phone number are required.");
      return;
    }

    setBusy(true);
    const pinError = await verifyPincode();
    if (pinError) {
      setError(pinError);
      setBusy(false);
      return;
    }

    const composed = composeAddress(address, parts);
    const finalLabel = (label === "Other" ? customLabel.trim() : label) || "Home";
    try {
      await onSave({
        ...composed,
        latitude: address.latitude ?? null,
        longitude: address.longitude ?? null,
        label: finalLabel,
        is_default: isDefault,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save address.");
    } finally {
      setBusy(false);
    }
  }

  const isIndia = countryNameToCode(address.country) === "IN";
  const cityOptions = isIndia ? (INDIAN_CITIES_BY_STATE[address.state] ?? []) : [];

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <label className="flex-1">
          <span className="mb-1 block text-xs font-medium uppercase tracking-widest text-muted-foreground">
            Search location
          </span>
          <div
            ref={acRef}
            className="rounded-full bg-background text-foreground ring-1 ring-border [&_gmp-place-autocomplete]:w-full [&_input]:!w-full [&_input]:!rounded-full [&_input]:!border-0 [&_input]:!bg-background [&_input]:!px-4 [&_input]:!py-2.5 [&_input]:!text-sm [&_input]:!text-foreground [&_input]:!outline-none [&_input]:placeholder:!text-muted-foreground"
          />
          {!mapsReady ? (
            <span className="mt-1 block text-[10px] text-muted-foreground">Loading map…</span>
          ) : null}
        </label>
        <button
          type="button"
          onClick={useMyLocation}
          disabled={locating}
          className="inline-flex h-11 items-center justify-center gap-2 self-end rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-[var(--bark)] disabled:opacity-60"
        >
          <LocateFixed className="size-4" />
          {locating ? "Locating…" : "Use my location"}
        </button>
      </div>

      <div className="relative overflow-hidden rounded-2xl ring-1 ring-border">
        <div ref={mapDivRef} className="h-64 w-full bg-muted" />
        {!mapsReady ? (
          <div className="absolute inset-0 flex items-center justify-center text-xs text-muted-foreground">
            Loading map…
          </div>
        ) : null}
      </div>

      {mapNote ? (
        <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
          <MapPin className="mt-0.5 size-3.5 shrink-0 text-primary" />
          <span>Pinned: {mapNote}</span>
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">
          Tap "Use my location", search a place, drop the pin, or just type the address in below.
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Recipient name" value={address.full_name} onChange={(v) => setAddress({ ...address, full_name: v })} required />
        <Field label="Phone (for delivery)" type="tel" value={address.phone} onChange={(v) => setAddress({ ...address, phone: v })} required />
        <Field label="Flat / House no / Building name" value={parts.house_no} onChange={(v) => setParts({ ...parts, house_no: v })} required />
        <Field label="Floor (optional)" value={parts.floor} onChange={(v) => setParts({ ...parts, floor: v })} />
        <div className="sm:col-span-2">
          <Field label="Area / Sector / Locality" value={parts.area} onChange={(v) => setParts({ ...parts, area: v })} required />
        </div>
        <div className="sm:col-span-2">
          <Field label="Nearby landmark (optional)" value={parts.landmark} onChange={(v) => setParts({ ...parts, landmark: v })} />
        </div>
        <Field
          label="Postal code"
          value={address.postal_code}
          onChange={(v) => setAddress({ ...address, postal_code: v })}
          required
        />
        <Field
          label="City"
          value={address.city}
          onChange={(v) => setAddress({ ...address, city: v })}
          suggestions={cityOptions}
          required
        />
        {isIndia ? (
          <Select
            label="State"
            value={address.state}
            onChange={(v) => setAddress((a) => ({ ...a, state: v, city: "" }))}
            options={INDIAN_STATES}
            placeholder="Select state"
            required
          />
        ) : (
          <Field label="State / Province" value={address.state} onChange={(v) => setAddress({ ...address, state: v })} required />
        )}
        <Select
          label="Country"
          value={address.country}
          onChange={(v) =>
            setAddress((a) => ({ ...a, country: v, state: "", city: "" }))
          }
          options={COUNTRIES.map((c) => c.name)}
          required
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium uppercase tracking-widest text-muted-foreground">Save as</span>
          <select
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="w-full rounded-full bg-background px-4 py-2.5 text-sm ring-1 ring-border focus:outline-none focus:ring-2 focus:ring-primary"
          >
            {LABEL_OPTIONS.map((l) => (
              <option key={l} value={l}>{l}</option>
            ))}
          </select>
        </label>
        {label === "Other" ? (
          <Field label="Custom label" value={customLabel} onChange={setCustomLabel} required />
        ) : (
          <label className="flex items-center gap-2 text-sm self-end pb-2">
            <input
              type="checkbox"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
              className="size-4"
            />
            Set as default address
          </label>
        )}
        {label === "Other" ? (
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input
              type="checkbox"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
              className="size-4"
            />
            Set as default address
          </label>
        ) : null}
      </div>

      {error ? <p className="rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p> : null}

      <div className="flex flex-wrap gap-3 pt-2">
        <button
          type="submit"
          disabled={busy}
          className="rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-[var(--bark)] disabled:opacity-60"
        >
          {busy ? "Saving…" : saveLabel ?? "Save address"}
        </button>
        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded-full border border-border px-6 py-2.5 text-sm font-medium hover:bg-muted disabled:opacity-60"
          >
            Cancel
          </button>
        ) : null}
      </div>
    </form>
  );
}

function Field(props: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  onBlur?: (v: string) => void;
  type?: string;
  required?: boolean;
  suggestions?: string[];
}) {
  const listId = props.suggestions?.length
    ? `suggestions-${props.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`
    : undefined;
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-xs font-medium uppercase tracking-widest text-muted-foreground">{props.label}</span>
      <input
        type={props.type ?? "text"}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        onBlur={(e) => props.onBlur?.(e.target.value)}
        required={props.required}
        list={listId}
        className="w-full rounded-full bg-background px-4 py-2.5 text-sm ring-1 ring-border transition-colors focus:outline-none focus:ring-2 focus:ring-primary"
      />
      {listId ? (
        <datalist id={listId}>
          {props.suggestions?.map((option) => <option key={option} value={option} />)}
        </datalist>
      ) : null}
    </label>
  );
}

function Select(props: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: string[];
  placeholder?: string;
  required?: boolean;
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-xs font-medium uppercase tracking-widest text-muted-foreground">{props.label}</span>
      <select
        value={props.options.includes(props.value) ? props.value : ""}
        onChange={(e) => props.onChange(e.target.value)}
        required={props.required}
        className="w-full rounded-full bg-background px-4 py-2.5 text-sm ring-1 ring-border focus:outline-none focus:ring-2 focus:ring-primary"
      >
        <option value="" disabled>{props.placeholder ?? `Select ${props.label.toLowerCase()}`}</option>
        {props.options.map((o) => (
          <option key={o} value={o}>{o}</option>
        ))}
      </select>
    </label>
  );
}
