import { Country, State } from "country-state-city";

type PhoneMeta = { maxDigits: number };

// Per-country phone rules; anything not listed defaults to 15 digits (E.164 max).
const PHONE_META: Record<string, PhoneMeta> = {
  IN: { maxDigits: 10 },
  US: { maxDigits: 10 },
  CA: { maxDigits: 10 },
  GB: { maxDigits: 10 },
  AU: { maxDigits: 9 },
  AE: { maxDigits: 9 },
  SG: { maxDigits: 8 },
};

export type CountryEntry = { code: string; name: string; dial: string; maxDigits: number };

const ALL_COUNTRIES: CountryEntry[] = Country.getAllCountries().map((c) => ({
  code: c.isoCode,
  name: c.name,
  dial: c.phonecode?.startsWith("+") ? c.phonecode : `+${c.phonecode ?? ""}`,
  maxDigits: PHONE_META[c.isoCode]?.maxDigits ?? 15,
}));

// Preferred countries first, then the rest alphabetically.
const PREFERRED = ["IN", "US", "GB", "CA", "AU", "AE", "SG"];
export const COUNTRIES: CountryEntry[] = [
  ...PREFERRED.map((code) => ALL_COUNTRIES.find((c) => c.code === code)).filter(
    (x): x is CountryEntry => Boolean(x),
  ),
  ...ALL_COUNTRIES.filter((c) => !PREFERRED.includes(c.code)).sort((a, b) =>
    a.name.localeCompare(b.name),
  ),
];

export function formatPhoneByCountry(digits: string, countryName: string): string {
  const clean = digits.replace(/\D/g, "");
  const c = COUNTRIES.find((x) => x.name === countryName);
  if (!c) return clean.slice(0, 15);
  const trimmed = clean.slice(0, c.maxDigits);
  if (c.code === "IN" && trimmed.length > 5) return `${trimmed.slice(0, 5)} ${trimmed.slice(5)}`;
  if (c.code === "US" || c.code === "CA") {
    if (trimmed.length > 6) return `(${trimmed.slice(0, 3)}) ${trimmed.slice(3, 6)}-${trimmed.slice(6)}`;
    if (trimmed.length > 3) return `(${trimmed.slice(0, 3)}) ${trimmed.slice(3)}`;
  }
  if (c.code === "GB" && trimmed.length > 5) return `${trimmed.slice(0, 5)} ${trimmed.slice(5)}`;
  return trimmed;
}

export function countryNameToCode(name: string): string {
  const hit = COUNTRIES.find(
    (c) => c.name.toLowerCase() === (name || "").toLowerCase() || c.code.toLowerCase() === (name || "").toLowerCase(),
  );
  return hit?.code ?? "IN";
}

export function countryCodeToName(code: string): string {
  return COUNTRIES.find((c) => c.code === code)?.name ?? code;
}

// Cache computed state lists per country to avoid rebuilding on every render.
const stateCache: Record<string, string[]> = {};
export function getStatesForCountry(code: string): string[] {
  if (!code) return [];
  if (stateCache[code]) return stateCache[code];
  const list = (State.getStatesOfCountry(code) ?? [])
    .map((s) => s.name)
    .sort((a, b) => a.localeCompare(b));
  stateCache[code] = list;
  return list;
}

// Lazy proxy so existing `STATES_BY_COUNTRY[code]` lookups still work for every country.
export const STATES_BY_COUNTRY: Record<string, string[]> = new Proxy(
  {},
  {
    get(_t, prop: string) {
      const list = getStatesForCountry(prop);
      return list.length ? list : undefined;
    },
    has(_t, prop: string) {
      return getStatesForCountry(String(prop)).length > 0;
    },
  },
) as Record<string, string[]>;

// Label overrides for regions that don't call their subdivision "State".
const STATE_LABEL_OVERRIDES: Record<string, string> = {
  CA: "Province",
  GB: "Region",
  AE: "Emirate",
  SG: "Region",
  AU: "State / Territory",
  IE: "County",
  IT: "Province",
  ES: "Province",
  FR: "Region",
  DE: "State",
  NL: "Province",
  BE: "Province",
  CH: "Canton",
  ZA: "Province",
  NZ: "Region",
  JP: "Prefecture",
  KR: "Province",
  CN: "Province",
  BR: "State",
  MX: "State",
  RU: "Region",
};

export const STATE_LABEL_BY_COUNTRY: Record<string, string> = new Proxy(
  {},
  {
    get(_t, prop: string) {
      return STATE_LABEL_OVERRIDES[prop] ?? "State / Province";
    },
  },
) as Record<string, string>;

// Kept for backward compatibility with existing India city hints.
export const INDIAN_CITIES_BY_STATE: Record<string, string[]> = {
  "Andhra Pradesh": ["Visakhapatnam", "Vijayawada", "Guntur", "Nellore", "Tirupati"],
  Assam: ["Guwahati", "Dibrugarh", "Silchar", "Jorhat"],
  Bihar: ["Patna", "Gaya", "Bhagalpur", "Muzaffarpur"],
  Chhattisgarh: ["Raipur", "Bhilai", "Bilaspur", "Korba"],
  Delhi: ["New Delhi", "Delhi"],
  Goa: ["Panaji", "Margao", "Vasco da Gama", "Mapusa"],
  Gujarat: ["Ahmedabad", "Surat", "Vadodara", "Rajkot", "Gandhinagar"],
  Haryana: ["Gurugram", "Faridabad", "Panipat", "Ambala", "Rohtak"],
  "Himachal Pradesh": ["Shimla", "Dharamshala", "Solan", "Mandi"],
  Jharkhand: ["Ranchi", "Jamshedpur", "Dhanbad", "Bokaro"],
  Karnataka: ["Bengaluru", "Mysuru", "Mangaluru", "Hubballi", "Belagavi"],
  Kerala: ["Thiruvananthapuram", "Kochi", "Kozhikode", "Thrissur", "Kollam"],
  "Madhya Pradesh": ["Indore", "Bhopal", "Jabalpur", "Gwalior", "Ujjain"],
  Maharashtra: ["Mumbai", "Pune", "Nagpur", "Nashik", "Thane", "Aurangabad"],
  Odisha: ["Bhubaneswar", "Cuttack", "Rourkela", "Puri"],
  Punjab: ["Ludhiana", "Amritsar", "Jalandhar", "Patiala", "Mohali"],
  Rajasthan: ["Jaipur", "Jodhpur", "Udaipur", "Kota", "Ajmer"],
  "Tamil Nadu": ["Chennai", "Coimbatore", "Madurai", "Tiruchirappalli", "Salem"],
  Telangana: ["Hyderabad", "Warangal", "Nizamabad", "Karimnagar"],
  "Uttar Pradesh": ["Lucknow", "Kanpur", "Noida", "Ghaziabad", "Agra", "Varanasi", "Prayagraj"],
  Uttarakhand: ["Dehradun", "Haridwar", "Haldwani", "Roorkee"],
  "West Bengal": ["Kolkata", "Howrah", "Durgapur", "Siliguri", "Asansol"],
  Chandigarh: ["Chandigarh"],
  Puducherry: ["Puducherry"],
};
