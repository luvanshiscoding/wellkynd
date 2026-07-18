export type Address = {
  id?: string;
  full_name: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  postal_code: string;
  country: string;
  latitude?: number | null;
  longitude?: number | null;
  label?: string | null;
};

export type AddressBookEntry = Address & {
  id: string;
  is_default: boolean;
  updated_at?: string;
};

export type LocalParts = { house_no: string; floor: string; area: string; landmark: string };

export const EMPTY_ADDRESS: Address = {
  full_name: "",
  phone: "",
  line1: "",
  line2: "",
  city: "",
  state: "",
  postal_code: "",
  country: "India",
  latitude: null,
  longitude: null,
  label: "Home",
};

export const EMPTY_PARTS: LocalParts = { house_no: "", floor: "", area: "", landmark: "" };

export function extractVerifiedGoogleAddress(gp: Record<string, string>) {
  const area = [
    gp.sublocality_level_1,
    gp.sublocality_level_2,
    gp.neighborhood,
    gp.route,
    gp.locality,
  ]
    .filter(Boolean)
    .join(", ");

  const city =
    gp.locality ||
    gp.postal_town ||
    gp.administrative_area_level_3 ||
    gp.administrative_area_level_2 ||
    "";

  return {
    area,
    city,
    state: gp.administrative_area_level_1 || "",
    postal_code: gp.postal_code || "",
    country: gp.country || "India",
  };
}

export function parseAddressToParts(a: Address): LocalParts {
  const l1 = (a.line1 ?? "").trim();
  let house_no = l1;
  let floor = "";
  const floorMatch = l1.match(/^(.*?),\s*Floor\s+(.+)$/i);
  if (floorMatch) {
    house_no = floorMatch[1].trim();
    floor = floorMatch[2].trim();
  }
  const l2 = (a.line2 ?? "").trim();
  let area = l2;
  let landmark = "";
  const lmMatch = l2.match(/^(.*?),\s*Landmark:\s*(.+)$/i);
  if (lmMatch) {
    area = lmMatch[1].trim();
    landmark = lmMatch[2].trim();
  }
  return { house_no, floor, area, landmark };
}

export function composeAddress(a: Address, parts: LocalParts): Address {
  const line1 = [parts.house_no.trim(), parts.floor.trim() ? `Floor ${parts.floor.trim()}` : ""]
    .filter(Boolean)
    .join(", ");
  const line2 = [parts.area.trim(), parts.landmark.trim() ? `Landmark: ${parts.landmark.trim()}` : ""]
    .filter(Boolean)
    .join(", ");
  return { ...a, line1, line2: line2 || null };
}

export function summarizeAddress(a: Address) {
  return [a.line1, a.line2, a.city, a.state, a.postal_code, a.country].filter(Boolean).join(", ");
}

export function isAddressVerified(a: Partial<AddressBookEntry>): boolean {
  return Boolean(
    a.latitude != null &&
      a.longitude != null &&
      a.line1 &&
      a.line2 &&
      a.city &&
      a.state &&
      a.postal_code &&
      a.country,
  );
}
