import { useEffect, useRef, useState } from "react";
import {
  type Address,
  type AddressBookEntry,
  type LocalParts,
  EMPTY_ADDRESS,
  EMPTY_PARTS,
  parseAddressToParts,
  composeAddress,
} from "@/lib/addresses";
import { COUNTRIES, INDIAN_CITIES_BY_STATE, STATES_BY_COUNTRY, STATE_LABEL_BY_COUNTRY, countryNameToCode, formatPhoneByCountry } from "@/lib/regions";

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
  const [pinLookupNote, setPinLookupNote] = useState<string>("");
  const [pinLoading, setPinLoading] = useState(false);
  const [mapsReady, setMapsReady] = useState(false);
  const areaAcRef = useRef<HTMLDivElement | null>(null);

  const countryCode = countryNameToCode(address.country);
  const isIndia = countryCode === "IN";
  const cityOptions = isIndia ? (INDIAN_CITIES_BY_STATE[address.state] ?? []) : [];

  // Auto-sync PIN lookup — India uses postalpincode.in; other countries use zippopotam.us
  useEffect(() => {
    const clean = address.postal_code.trim();
    if (!clean) {
      setPinLookupNote("");
      return;
    }
    // Basic per-country pattern gate to avoid firing on every keystroke
    const patterns: Record<string, RegExp> = {
      IN: /^\d{6}$/,
      US: /^\d{5}$/,
      CA: /^[A-Za-z]\d[A-Za-z] ?\d[A-Za-z]\d$/,
      GB: /^[A-Za-z]{1,2}\d[A-Za-z\d]? ?\d[A-Za-z]{2}$/,
      AU: /^\d{4}$/,
      AE: /^\d{5}$/,
      SG: /^\d{6}$/,
    };
    const pattern = patterns[countryCode];
    if (pattern && !pattern.test(clean)) {
      setPinLookupNote("");
      return;
    }

    let cancelled = false;
    setPinLoading(true);
    setPinLookupNote("");
    (async () => {
      try {
        if (isIndia) {
          const res = await fetch(`https://api.postalpincode.in/pincode/${clean}`);
          const json = await res.json();
          if (cancelled) return;
          const entry = Array.isArray(json) ? json[0] : null;
          const office = entry?.PostOffice?.[0];
          if (entry?.Status === "Success" && office) {
            const city = office.District || office.Block || "";
            const state = office.State || "";
            setAddress((a) => ({ ...a, city: a.city || city, state: a.state || state }));
            setPinLookupNote(`Detected: ${city}, ${state}. Edit if needed.`);
          } else {
            setPinLookupNote("Couldn't find this PIN — enter city and state manually.");
          }
        } else {
          const res = await fetch(`https://api.zippopotam.us/${countryCode}/${encodeURIComponent(clean)}`);
          if (!res.ok) {
            if (!cancelled) setPinLookupNote("Couldn't find this postal code — enter city and state manually.");
            return;
          }
          const json = await res.json();
          if (cancelled) return;
          const place = json?.places?.[0];
          if (place) {
            const city = place["place name"] || "";
            const state = place["state"] || place["state abbreviation"] || "";
            setAddress((a) => ({ ...a, city: a.city || city, state: a.state || state }));
            setPinLookupNote(`Detected: ${city}${state ? ", " + state : ""}. Edit if needed.`);
          } else {
            setPinLookupNote("Couldn't find this postal code — enter city and state manually.");
          }
        }
      } catch {
        if (!cancelled) setPinLookupNote("Postal code lookup unavailable — enter city and state manually.");
      } finally {
        if (!cancelled) setPinLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [address.postal_code, countryCode, isIndia]);

  // Load Google Maps JS (Places library) for area autocomplete — uses your BYO browser key
  useEffect(() => {
    const key = import.meta.env.VITE_GOOGLE_MAPS_BROWSER_KEY as string | undefined;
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
    )}&libraries=places&loading=async&callback=initGoogleMapsAddress`;
    document.head.appendChild(s);
  }, []);

  // Mount PlaceAutocompleteElement into the area field
  useEffect(() => {
    if (!mapsReady || !areaAcRef.current) return;
    let el: any;
    let cancelled = false;
    (async () => {
      try {
        const places = await window.google.maps.importLibrary("places");
        if (cancelled || !areaAcRef.current) return;
        el = new places.PlaceAutocompleteElement();
        el.style.width = "100%";
        if (parts.area) {
          try { el.value = parts.area; } catch { /* ignore */ }
        }
        areaAcRef.current.innerHTML = "";
        areaAcRef.current.appendChild(el);

        // Google's autocomplete input lives inside its shadow root, so page-level
        // utility classes cannot reliably color typed text. Apply the semantic
        // autocomplete color directly once the internal input is rendered.
        const styleAutocompleteInput = () => {
          const input = el.shadowRoot?.querySelector("input") as HTMLInputElement | null;
          if (!input) return false;
          input.style.setProperty("color", "var(--autocomplete-foreground)", "important");
          input.style.setProperty("-webkit-text-fill-color", "var(--autocomplete-foreground)", "important");
          input.style.setProperty("opacity", "1", "important");
          return true;
        };
        if (!styleAutocompleteInput()) {
          const observer = new MutationObserver(() => {
            if (styleAutocompleteInput()) observer.disconnect();
          });
          observer.observe(el.shadowRoot ?? el, { childList: true, subtree: true });
          window.setTimeout(() => observer.disconnect(), 5000);
        }
        el.addEventListener("gmp-select", async (e: any) => {
          const placeRaw = e?.placePrediction?.toPlace?.() ?? e?.place;
          if (!placeRaw) return;
          await placeRaw.fetchFields({ fields: ["addressComponents", "formattedAddress", "displayName"] });
          const gp: Record<string, string> = {};
          for (const c of placeRaw.addressComponents ?? []) {
            for (const t of c.types ?? []) gp[t] = c.longText ?? c.shortText ?? "";
          }
          const areaText = [
            gp.sublocality_level_1,
            gp.sublocality_level_2,
            gp.neighborhood,
            gp.route,
            gp.locality,
          ]
            .filter(Boolean)
            .join(", ") || placeRaw.displayName || placeRaw.formattedAddress || "";
          setParts((p) => ({ ...p, area: areaText }));
          setAddress((a) => ({
            ...a,
            city: gp.postal_town || gp.administrative_area_level_3 || gp.locality || gp.administrative_area_level_2 || "",
            state: gp.administrative_area_level_1 || "",
            postal_code: gp.postal_code || "",
            country: gp.country || a.country,
          }));
          setPinLookupNote("");
        });
      } catch (err) {
        console.warn("Places autocomplete failed", err);
      }
    })();
    return () => {
      cancelled = true;
      if (el && el.parentNode) el.parentNode.removeChild(el);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapsReady]);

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
    const composed = composeAddress(address, parts);
    const finalLabel = (label === "Other" ? customLabel.trim() : label) || "Home";
    try {
      await onSave({
        ...composed,
        latitude: null,
        longitude: null,
        label: finalLabel,
        is_default: isDefault,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save address.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Recipient name" value={address.full_name} onChange={(v) => setAddress({ ...address, full_name: v })} required />
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium uppercase tracking-widest text-muted-foreground">Phone (for delivery)</span>
          <div className="flex items-stretch overflow-hidden rounded-full ring-1 ring-border focus-within:ring-2 focus-within:ring-primary">
            <span className="inline-flex items-center bg-muted px-3 text-sm text-muted-foreground">
              {COUNTRIES.find((c) => c.name === address.country)?.dial ?? "+"}
            </span>
            <input
              type="tel"
              inputMode="tel"
              value={address.phone}
              onChange={(e) => setAddress({ ...address, phone: formatPhoneByCountry(e.target.value, address.country) })}
              required
              className="w-full bg-background px-3 py-2.5 text-sm outline-none"
            />
          </div>
        </label>
        <Field label="Flat / House no / Building name" value={parts.house_no} onChange={(v) => setParts({ ...parts, house_no: v })} required />
        <Field label="Floor (optional)" value={parts.floor} onChange={(v) => setParts({ ...parts, floor: v })} />
        <div className="sm:col-span-2">
          <label className="block text-sm">
            <span className="mb-1 block text-xs font-medium uppercase tracking-widest text-muted-foreground">
              Area / Sector / Locality
            </span>
            {mapsReady ? (
              <div
                ref={areaAcRef}
                style={{ ["--gmpx-color-surface" as any]: "var(--background)", ["--gmpx-color-on-surface" as any]: "var(--autocomplete-foreground)", ["--gmpx-color-on-surface-variant" as any]: "var(--muted-foreground)", ["--gmpx-color-primary" as any]: "var(--primary)", ["--gmpx-font-family-base" as any]: "var(--font-sans)", color: "var(--autocomplete-foreground)" }}
                className="rounded-full bg-background ring-1 ring-border [&_gmp-place-autocomplete]:w-full [&_gmp-place-autocomplete]:!bg-background [&_input]:!w-full [&_input]:!rounded-full [&_input]:!border-0 [&_input]:!bg-background [&_input]:!px-4 [&_input]:!py-2.5 [&_input]:!text-sm [&_input]:!outline-none [&_input]:placeholder:!text-muted-foreground"
              />
            ) : (
              <input
                type="text"
                value={parts.area}
                onChange={(e) => setParts({ ...parts, area: e.target.value })}
                required
                className="w-full rounded-full bg-background px-4 py-2.5 text-sm ring-1 ring-border transition-colors focus:outline-none focus:ring-2 focus:ring-primary"
              />
            )}
            <span className="mt-1 block text-[11px] text-muted-foreground">
              Start typing to see Google suggestions, or just type it manually.
            </span>
          </label>
        </div>
        <div className="sm:col-span-2">
          <Field label="Nearby landmark (optional)" value={parts.landmark} onChange={(v) => setParts({ ...parts, landmark: v })} />
        </div>
        <div>
          <Field
            label={isIndia ? "Postal code (PIN)" : "Postal code"}
            value={address.postal_code}
            onChange={(v) => setAddress({ ...address, postal_code: v })}
            required
          />
          {pinLoading ? (
            <p className="mt-1 text-[11px] text-muted-foreground">Looking up PIN…</p>
          ) : pinLookupNote ? (
            <p className="mt-1 text-[11px] text-muted-foreground">{pinLookupNote}</p>
          ) : isIndia ? (
            <p className="mt-1 text-[11px] text-muted-foreground">We'll autofill city and state as soon as you enter a valid 6-digit PIN.</p>
          ) : (
            <p className="mt-1 text-[11px] text-muted-foreground">We'll autofill city and state from your postal code.</p>
          )}
        </div>
        <Field
          label="City"
          value={address.city}
          onChange={(v) => setAddress({ ...address, city: v })}
          suggestions={cityOptions}
          required
        />
        {STATES_BY_COUNTRY[countryCode] ? (
          <Select
            label={STATE_LABEL_BY_COUNTRY[countryCode] ?? "State"}
            value={address.state}
            onChange={(v) => setAddress((a) => ({ ...a, state: v, city: "" }))}
            options={STATES_BY_COUNTRY[countryCode]}
            placeholder={`Select ${(STATE_LABEL_BY_COUNTRY[countryCode] ?? "state").toLowerCase()}`}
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
