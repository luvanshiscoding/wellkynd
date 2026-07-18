import { useState } from "react";
import {
  type Address,
  type AddressBookEntry,
  type LocalParts,
  EMPTY_ADDRESS,
  EMPTY_PARTS,
  parseAddressToParts,
  composeAddress,
} from "@/lib/addresses";
import { COUNTRIES, INDIAN_CITIES_BY_STATE, INDIAN_STATES, countryNameToCode } from "@/lib/regions";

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

  const isIndia = countryNameToCode(address.country) === "IN";
  const cityOptions = isIndia ? (INDIAN_CITIES_BY_STATE[address.state] ?? []) : [];

  async function lookupPin(pin: string) {
    const clean = pin.trim();
    if (!isIndia || !/^\d{6}$/.test(clean)) {
      setPinLookupNote("");
      return;
    }
    setPinLoading(true);
    setPinLookupNote("");
    try {
      const res = await fetch(`https://api.postalpincode.in/pincode/${clean}`);
      const json = await res.json();
      const entry = Array.isArray(json) ? json[0] : null;
      const office = entry?.PostOffice?.[0];
      if (entry?.Status === "Success" && office) {
        const city = office.District || office.Block || "";
        const state = office.State || "";
        setAddress((a) => ({
          ...a,
          city: a.city || city,
          state: a.state || state,
        }));
        setPinLookupNote(`Detected: ${city}, ${state}. Edit if needed.`);
      } else {
        setPinLookupNote("Couldn't find this PIN — enter city and state manually.");
      }
    } catch {
      setPinLookupNote("PIN lookup unavailable — enter city and state manually.");
    } finally {
      setPinLoading(false);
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
        <Field label="Phone (for delivery)" type="tel" value={address.phone} onChange={(v) => setAddress({ ...address, phone: v })} required />
        <Field label="Flat / House no / Building name" value={parts.house_no} onChange={(v) => setParts({ ...parts, house_no: v })} required />
        <Field label="Floor (optional)" value={parts.floor} onChange={(v) => setParts({ ...parts, floor: v })} />
        <div className="sm:col-span-2">
          <Field label="Area / Sector / Locality" value={parts.area} onChange={(v) => setParts({ ...parts, area: v })} required />
        </div>
        <div className="sm:col-span-2">
          <Field label="Nearby landmark (optional)" value={parts.landmark} onChange={(v) => setParts({ ...parts, landmark: v })} />
        </div>
        <div>
          <Field
            label={isIndia ? "Postal code (PIN)" : "Postal code"}
            value={address.postal_code}
            onChange={(v) => setAddress({ ...address, postal_code: v })}
            onBlur={(v) => lookupPin(v)}
            required
          />
          {pinLoading ? (
            <p className="mt-1 text-[11px] text-muted-foreground">Looking up PIN…</p>
          ) : pinLookupNote ? (
            <p className="mt-1 text-[11px] text-muted-foreground">{pinLookupNote}</p>
          ) : isIndia ? (
            <p className="mt-1 text-[11px] text-muted-foreground">We'll autofill city and state after you enter a 6-digit PIN.</p>
          ) : null}
        </div>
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
