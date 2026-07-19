export const COUNTRIES = [
  { code: "IN", name: "India", dial: "+91", maxDigits: 10 },
  { code: "US", name: "United States", dial: "+1", maxDigits: 10 },
  { code: "GB", name: "United Kingdom", dial: "+44", maxDigits: 10 },
  { code: "CA", name: "Canada", dial: "+1", maxDigits: 10 },
  { code: "AU", name: "Australia", dial: "+61", maxDigits: 9 },
  { code: "AE", name: "United Arab Emirates", dial: "+971", maxDigits: 9 },
  { code: "SG", name: "Singapore", dial: "+65", maxDigits: 8 },
];

export function formatPhoneByCountry(digits: string, countryName: string): string {
  const clean = digits.replace(/\D/g, "");
  const c = COUNTRIES.find((x) => x.name === countryName);
  if (!c) return clean;
  const trimmed = clean.slice(0, c.maxDigits);
  if (c.code === "IN" && trimmed.length > 5) return `${trimmed.slice(0, 5)} ${trimmed.slice(5)}`;
  if (c.code === "US" || c.code === "CA") {
    if (trimmed.length > 6) return `(${trimmed.slice(0, 3)}) ${trimmed.slice(3, 6)}-${trimmed.slice(6)}`;
    if (trimmed.length > 3) return `(${trimmed.slice(0, 3)}) ${trimmed.slice(3)}`;
  }
  if (c.code === "GB" && trimmed.length > 5) return `${trimmed.slice(0, 5)} ${trimmed.slice(5)}`;
  return trimmed;
}


export const INDIAN_STATES = [
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
  "Andaman and Nicobar Islands",
  "Chandigarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi",
  "Jammu and Kashmir",
  "Ladakh",
  "Lakshadweep",
  "Puducherry",
];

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

export function countryNameToCode(name: string): string {
  const hit = COUNTRIES.find(
    (c) => c.name.toLowerCase() === (name || "").toLowerCase() || c.code.toLowerCase() === (name || "").toLowerCase(),
  );
  return hit?.code ?? "IN";
}

export function countryCodeToName(code: string): string {
  return COUNTRIES.find((c) => c.code === code)?.name ?? code;
}

export const US_STATES = [
  "Alabama","Alaska","Arizona","Arkansas","California","Colorado","Connecticut","Delaware",
  "District of Columbia","Florida","Georgia","Hawaii","Idaho","Illinois","Indiana","Iowa",
  "Kansas","Kentucky","Louisiana","Maine","Maryland","Massachusetts","Michigan","Minnesota",
  "Mississippi","Missouri","Montana","Nebraska","Nevada","New Hampshire","New Jersey",
  "New Mexico","New York","North Carolina","North Dakota","Ohio","Oklahoma","Oregon",
  "Pennsylvania","Rhode Island","South Carolina","South Dakota","Tennessee","Texas","Utah",
  "Vermont","Virginia","Washington","West Virginia","Wisconsin","Wyoming",
];

export const CA_PROVINCES = [
  "Alberta","British Columbia","Manitoba","New Brunswick","Newfoundland and Labrador",
  "Nova Scotia","Ontario","Prince Edward Island","Quebec","Saskatchewan",
  "Northwest Territories","Nunavut","Yukon",
];

export const AU_STATES = [
  "Australian Capital Territory","New South Wales","Northern Territory","Queensland",
  "South Australia","Tasmania","Victoria","Western Australia",
];

export const GB_REGIONS = [
  "England","Scotland","Wales","Northern Ireland",
];

export const AE_EMIRATES = [
  "Abu Dhabi","Ajman","Dubai","Fujairah","Ras Al Khaimah","Sharjah","Umm Al Quwain",
];

export const SG_REGIONS = [
  "Central Region","East Region","North Region","North-East Region","West Region",
];

export const STATES_BY_COUNTRY: Record<string, string[]> = {
  IN: INDIAN_STATES,
  US: US_STATES,
  CA: CA_PROVINCES,
  AU: AU_STATES,
  GB: GB_REGIONS,
  AE: AE_EMIRATES,
  SG: SG_REGIONS,
};

export const STATE_LABEL_BY_COUNTRY: Record<string, string> = {
  IN: "State",
  US: "State",
  CA: "Province",
  AU: "State / Territory",
  GB: "Region",
  AE: "Emirate",
  SG: "Region",
};
