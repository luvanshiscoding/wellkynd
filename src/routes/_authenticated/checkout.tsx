import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useCart } from "@/lib/cart";
import { formatINR } from "@/lib/products";
import { createRazorpayOrder, verifyRazorpayPayment } from "@/lib/razorpay.functions";
import { RAZORPAY_KEY_ID } from "@/lib/razorpay-config";
import { buildOrderLines, saveOrder } from "@/lib/orders";
import { persistPaidOrder } from "@/lib/admin.functions";
import { reverseGeocode } from "@/lib/geocode.functions";
import { MapPin, LocateFixed } from "lucide-react";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
    google?: any;
    initGoogleMapsAddress?: () => void;
  }
}

export const Route = createFileRoute("/_authenticated/checkout")({
  head: () => ({
    meta: [
      { title: "Checkout — GutGood" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CheckoutPage,
});

type Address = {
  id?: string;
  full_name: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  postal_code: string;
  country: string;
};

type AddressBookEntry = Address & {
  id: string;
  is_default: boolean;
  updated_at?: string;
};

const EMPTY: Address = { full_name: "", phone: "", line1: "", line2: "", city: "", state: "", postal_code: "", country: "India" };

type LocalParts = { house_no: string; floor: string; area: string; landmark: string };
const EMPTY_PARTS: LocalParts = { house_no: "", floor: "", area: "", landmark: "" };

function extractVerifiedGoogleAddress(gp: Record<string, string>) {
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

function parseAddressToParts(a: Address): LocalParts {
  // line1 was stored as "<house>, Floor <floor>" (best-effort split)
  const l1 = (a.line1 ?? "").trim();
  let house_no = l1;
  let floor = "";
  const floorMatch = l1.match(/^(.*?),\s*Floor\s+(.+)$/i);
  if (floorMatch) {
    house_no = floorMatch[1].trim();
    floor = floorMatch[2].trim();
  }
  // line2 was stored as "<area>, Landmark: <landmark>"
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

function composeAddress(a: Address, parts: LocalParts): Address {
  const line1 = [parts.house_no.trim(), parts.floor.trim() ? `Floor ${parts.floor.trim()}` : ""].filter(Boolean).join(", ");
  const line2 = [parts.area.trim(), parts.landmark.trim() ? `Landmark: ${parts.landmark.trim()}` : ""].filter(Boolean).join(", ");
  return { ...a, line1, line2: line2 || null };
}

function summarizeAddress(a: Address) {
  return [a.line1, a.line2, a.city, a.state, a.postal_code, a.country].filter(Boolean).join(", ");
}

function CheckoutPage() {
  const { user } = Route.useRouteContext();
  const { detailedItems, items, subtotal, count, clear } = useCart();
  const navigate = useNavigate();
  const createOrder = useServerFn(createRazorpayOrder);
  const verifyPayment = useServerFn(verifyRazorpayPayment);
  const persistOrder = useServerFn(persistPaidOrder);
  const doReverseGeocode = useServerFn(reverseGeocode);

  const [address, setAddress] = useState<Address>(EMPTY);
  const [parts, setParts] = useState<LocalParts>(EMPTY_PARTS);
  const [savedAddresses, setSavedAddresses] = useState<AddressBookEntry[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [profileDefaults, setProfileDefaults] = useState<{ full_name: string; phone: string }>({ full_name: "", phone: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const acRef = useRef<HTMLDivElement | null>(null);
  const mapDivRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<any>(null);
  const markerRef = useRef<any>(null);
  const [mapsReady, setMapsReady] = useState(false);
  const [locating, setLocating] = useState(false);
  const [mapNote, setMapNote] = useState<string>("");
  const [locationVerified, setLocationVerified] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpBusy, setOtpBusy] = useState(false);
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [verifiedPhone, setVerifiedPhone] = useState("");
  const [otpMsg, setOtpMsg] = useState<{ ok?: string; err?: string }>({});

  async function sendPhoneOtp() {
    if (!address.phone) { setOtpMsg({ err: "Enter a phone number first." }); return; }
    setOtpBusy(true);
    setOtpMsg({});
    const { error } = await supabase.auth.updateUser({ phone: address.phone });
    setOtpBusy(false);
    if (error) setOtpMsg({ err: error.message });
    else { setOtpSent(true); setOtpMsg({ ok: `OTP sent to ${address.phone}.` }); }
  }

  async function verifyPhoneOtp() {
    if (!otpCode) return;
    setOtpBusy(true);
    setOtpMsg({});
    const { error } = await supabase.auth.verifyOtp({ phone: address.phone, token: otpCode, type: "phone_change" });
    setOtpBusy(false);
    if (error) setOtpMsg({ err: error.message });
    else {
      setPhoneVerified(true);
      setVerifiedPhone(address.phone);
      setOtpSent(false);
      setOtpCode("");
      setOtpMsg({ ok: "Phone verified." });
    }
  }

  const loadAddressIntoForm = useCallback((a: Address, selectedId?: string | null) => {
    setAddress(a);
    setParts(parseAddressToParts(a));
    setMapNote(summarizeAddress(a));
    setLocationVerified(Boolean(a.city && a.state && a.postal_code && a.country && (a.line2 ?? "").trim()));
    setSelectedAddressId(selectedId ?? a.id ?? null);
    setPhoneVerified(Boolean(verifiedPhone && a.phone === verifiedPhone));
    setOtpSent(false);
    setOtpCode("");
    setOtpMsg({});
  }, [verifiedPhone]);

  function startNewAddress() {
    loadAddressIntoForm(
      {
        ...EMPTY,
        full_name: profileDefaults.full_name,
        phone: profileDefaults.phone,
      },
      null,
    );
    setError(null);
  }

  const shipping = subtotal >= 1500 || subtotal === 0 ? 0 : 99;
  const total = subtotal + shipping;

  useEffect(() => {
    void (async () => {
      const { data: prof } = await supabase.from("profiles").select("full_name, phone").eq("id", user.id).maybeSingle();
      const defaults = {
        full_name: prof?.full_name ?? "",
        phone: prof?.phone ?? "",
      };
      setProfileDefaults(defaults);
      if (defaults.phone) {
        setVerifiedPhone(defaults.phone);
        setPhoneVerified(address.phone ? address.phone === defaults.phone : true);
      }

      const { data } = await supabase
        .from("addresses")
        .select("*")
        .eq("user_id", user.id)
        .order("is_default", { ascending: false })
        .order("updated_at", { ascending: false });

      const list = (data ?? []) as AddressBookEntry[];
      setSavedAddresses(list);
      const chosen = list.find((a) => a.is_default) ?? list[0];
      if (chosen) loadAddressIntoForm(chosen, chosen.id);
      else {
        loadAddressIntoForm(
          {
            ...EMPTY,
            full_name: defaults.full_name,
            phone: defaults.phone,
          },
          null,
        );
      }
    })();
  // `loadAddressIntoForm` depends on `verifiedPhone`, so keep this effect scoped to the logged-in user.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.id]);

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
    setLocationVerified(Boolean(resolved.area && resolved.city && resolved.state && resolved.postal_code && resolved.country));
  }, []);

  const applyReverse = useCallback(
    async (lat: number, lng: number, fallbackFormatted = "") => {
      const r = await doReverseGeocode({ data: { lat, lng } });
      applyResolvedAddress(r.parts ?? {}, r.formatted || fallbackFormatted);
      return r;
    },
    [applyResolvedAddress, doReverseGeocode],
  );

  // Load Google Maps JS + Places API (New) for address autocomplete
  useEffect(() => {
    const key = import.meta.env.VITE_GOOGLE_MAPS_BROWSER_KEY as string | undefined;
    const tracking = import.meta.env.VITE_GOOGLE_MAPS_TRACKING_ID as string | undefined;
    if (!key) return;
    if (window.google?.maps?.importLibrary) {
      setMapsReady(true);
      return;
    }
    const existing = document.getElementById("gmaps-js");
    if (existing) return;
    window.initGoogleMapsAddress = () => setMapsReady(true);
    const s = document.createElement("script");
    s.id = "gmaps-js";
    s.async = true;
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&libraries=places&loading=async&callback=initGoogleMapsAddress${tracking ? `&channel=${encodeURIComponent(tracking)}` : ""}`;
    document.head.appendChild(s);
  }, []);

  // Mount the PlaceAutocompleteElement once the API is ready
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
          if (loc && mapRef.current && markerRef.current) {
            const lat = typeof loc.lat === "function" ? loc.lat() : loc.lat;
            const lng = typeof loc.lng === "function" ? loc.lng() : loc.lng;
            const pos = { lat, lng };
            mapRef.current.setCenter(pos);
            mapRef.current.setZoom(17);
            markerRef.current.setPosition(pos);
            try {
              await applyReverse(lat, lng, formatted);
            } catch (err) {
              console.warn("Place reverse geocode failed", err);
              applyResolvedAddress(gp, formatted);
            }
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
  }, [mapsReady]);

  // Initialise the map + draggable marker
  useEffect(() => {
    if (!mapsReady || !mapDivRef.current || mapRef.current) return;
    let cancelled = false;
    (async () => {
      try {
        const mapsLib: any = await window.google.maps.importLibrary("maps");
        if (cancelled || !mapDivRef.current) return;
        const start = { lat: 20.5937, lng: 78.9629 }; // India centroid
        const map = new mapsLib.Map(mapDivRef.current, {
          center: start,
          zoom: 5,
          disableDefaultUI: true,
          zoomControl: true,
          clickableIcons: false,
        });
        const marker = new window.google.maps.Marker({ position: start, map, draggable: true });
        mapRef.current = map;
        markerRef.current = marker;

        marker.addListener("dragend", () => {
          const p = marker.getPosition();
          if (p) {
            void applyReverse(p.lat(), p.lng()).catch((err) => {
              console.warn("reverse geocode failed", err);
            });
          }
        });
        map.addListener("click", (e: any) => {
          if (!e.latLng) return;
          marker.setPosition(e.latLng);
          void applyReverse(e.latLng.lat(), e.latLng.lng()).catch((err) => {
            console.warn("reverse geocode failed", err);
          });
        });
      } catch (err) {
        console.warn("Map init failed", err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [applyReverse, mapsReady]);

  function useMyLocation() {
    if (!navigator.geolocation) {
      setError("Location isn't available in this browser.");
      return;
    }
    setError(null);
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        setError(null);
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        if (mapRef.current && markerRef.current) {
          mapRef.current.setCenter(p);
          mapRef.current.setZoom(17);
          markerRef.current.setPosition(p);
        }
        try {
          await applyReverse(p.lat, p.lng);
        } catch (err) {
          console.warn(err);
        }
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        setError(
          err.code === err.PERMISSION_DENIED
            ? "Location permission denied. You can still search or drag the pin."
            : "Couldn't fetch your location.",
        );
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  async function handleContinue(e: React.FormEvent) {
    e.preventDefault();
    if (count === 0 || loading) return;
    setError(null);
    setLoading(true);
    try {
      const composed = composeAddress(address, parts);
      if (!locationVerified || !mapNote) {
        throw new Error("Please search, pin, or use your current location to verify the delivery address.");
      }
      if (!parts.house_no.trim()) throw new Error("Please enter your flat / house no / building name.");
      if (!parts.area.trim() || !address.city.trim() || !address.state.trim() || !address.postal_code.trim() || !address.country.trim()) {
        throw new Error("Please choose a verified Google Maps address so locality, city, state, PIN, and country are auto-filled.");
      }
      if (!phoneVerified) throw new Error("Please verify your phone with OTP before continuing.");
      const payload = { ...composed, user_id: user.id, is_default: true };
      const saved = address.id
        ? await supabase.from("addresses").update(payload).eq("id", address.id)
        : await supabase.from("addresses").insert(payload);
      if (saved.error) throw new Error(saved.error.message);
      setAddress(composed);

      if (typeof window === "undefined" || !window.Razorpay) {
        await new Promise((r) => setTimeout(r, 400));
      }
      if (!window.Razorpay) throw new Error("Payment SDK failed to load. Please refresh and try again.");

      const order = await createOrder({ data: { items } });

      const rz = new window.Razorpay({
        key: RAZORPAY_KEY_ID,
        amount: order.amount,
        currency: order.currency,
        order_id: order.orderId,
        name: "GutGood",
        description: "Gut Health Supplements",
        prefill: {
          name: composed.full_name,
          email: user.email ?? "",
          contact: composed.phone,
        },
        notes: {
          address: `${composed.line1}, ${composed.city}, ${composed.state} ${composed.postal_code}`,
        },
        theme: { color: "#3d2f1f" },
        handler: async (response: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          try {
            await verifyPayment({ data: response });
            try {
              await persistOrder({
                data: {
                  razorpay_order_id: response.razorpay_order_id,
                  razorpay_payment_id: response.razorpay_payment_id,
                  razorpay_signature: response.razorpay_signature,
                  items,
                  address: {
                    full_name: composed.full_name,
                    phone: composed.phone,
                    line1: composed.line1,
                    line2: composed.line2,
                    city: composed.city,
                    state: composed.state,
                    postal_code: composed.postal_code,
                    country: composed.country,
                  },
                },
              });
            } catch (e) {
              console.warn("persistPaidOrder failed", e);
            }
            try {
              saveOrder({
                orderId: response.razorpay_order_id,
                paymentId: response.razorpay_payment_id,
                createdAt: Date.now(),
                subtotal: order.subtotal,
                shipping: order.shipping,
                total: order.total,
                items: buildOrderLines(items),
              });
            } catch (e) { console.warn(e); }
            clear();
            void navigate({ to: "/checkout/success", search: { payment_id: response.razorpay_payment_id, order_id: response.razorpay_order_id } });
          } catch (err) {
            console.error(err);
            setError("Payment verification failed. If you were charged, please contact us.");
          }
        },
        modal: { ondismiss: () => setLoading(false) },
      });
      rz.open();
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setLoading(false);
    }
  }

  if (count === 0) {
    return (
      <div className="mx-auto max-w-xl px-6 py-24 text-center">
        <h1 className="text-2xl font-medium">Your cart is empty</h1>
        <Link to="/shop" className="mt-6 inline-flex rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground">Shop the collection</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-6 py-16">
      <h1 className="text-3xl font-medium tracking-tight md:text-4xl">Checkout</h1>
      <p className="mt-2 text-sm text-muted-foreground">Confirm your delivery details, then continue to secure payment.</p>

      <form onSubmit={handleContinue} className="mt-10 grid gap-10 lg:grid-cols-[1fr_360px]">
        <div className="space-y-8">
          <section className="rounded-3xl bg-card p-6 ring-1 ring-border/60 md:p-8">
            <h2 className="text-lg font-medium">Shipping address</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Pin your location on the map, then complete the exact home address below so delivery reaches your door.
            </p>

            <div className="mt-4 space-y-3">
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
                  disabled={!mapsReady || locating}
                  className="inline-flex h-11 items-center justify-center gap-2 self-end rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-[var(--bark)] disabled:opacity-60"
                >
                  <LocateFixed className="size-4" />
                  {locating ? "Locating…" : "Use my location"}
                </button>
              </div>

              <div className="relative overflow-hidden rounded-2xl ring-1 ring-border">
                <div ref={mapDivRef} className="h-72 w-full bg-muted" />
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
                  Tap the map or drag the pin to your exact spot, then fine-tune the address below.
                </p>
              )}
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <Field label="Recipient name" value={address.full_name} onChange={(v) => setAddress({ ...address, full_name: v })} required />
              <div>
                <Field
                  label="Phone (for delivery)"
                  type="tel"
                  value={address.phone}
                  onChange={(v) => {
                    setAddress({ ...address, phone: v });
                    setPhoneVerified(false);
                    setOtpSent(false);
                    setOtpMsg({});
                  }}
                  required
                />
                {address.phone && !phoneVerified ? (
                  <div className="mt-2 space-y-2">
                    {!otpSent ? (
                      <button
                        type="button"
                        onClick={sendPhoneOtp}
                        disabled={otpBusy}
                        className="rounded-full border border-primary px-4 py-1.5 text-xs font-semibold text-primary hover:bg-primary/10 disabled:opacity-60"
                      >
                        {otpBusy ? "Sending…" : "Send OTP to verify"}
                      </button>
                    ) : (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={otpCode}
                          onChange={(e) => setOtpCode(e.target.value)}
                          placeholder="Enter OTP"
                          className="w-32 rounded-full bg-background px-3 py-1.5 text-sm ring-1 ring-border focus:outline-none focus:ring-2 focus:ring-primary"
                        />
                        <button
                          type="button"
                          onClick={verifyPhoneOtp}
                          disabled={otpBusy}
                          className="rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-[var(--bark)] disabled:opacity-60"
                        >
                          {otpBusy ? "Verifying…" : "Verify"}
                        </button>
                        <button
                          type="button"
                          onClick={sendPhoneOtp}
                          disabled={otpBusy}
                          className="text-xs text-muted-foreground hover:text-foreground disabled:opacity-60"
                        >
                          Resend
                        </button>
                      </div>
                    )}
                    {otpMsg.ok ? <p className="text-xs text-primary">{otpMsg.ok}</p> : null}
                    {otpMsg.err ? <p className="text-xs text-destructive">{otpMsg.err}</p> : null}
                  </div>
                ) : phoneVerified ? (
                  <p className="mt-2 text-xs font-medium text-primary">✓ Phone verified</p>
                ) : null}
              </div>
              <Field label="Flat / House no / Building name" value={parts.house_no} onChange={(v) => setParts({ ...parts, house_no: v })} required />
              <Field label="Floor (optional)" value={parts.floor} onChange={(v) => setParts({ ...parts, floor: v })} />
              <div className="sm:col-span-2"><Field label="Area / Sector / Locality" value={parts.area} onChange={(v) => setParts({ ...parts, area: v })} required readOnly /></div>
              <div className="sm:col-span-2"><Field label="Nearby landmark (optional)" value={parts.landmark} onChange={(v) => setParts({ ...parts, landmark: v })} /></div>
              <Field label="City" value={address.city} onChange={(v) => setAddress({ ...address, city: v })} required readOnly />
              <Field label="State" value={address.state} onChange={(v) => setAddress({ ...address, state: v })} required readOnly />
              <Field label="Postal code" value={address.postal_code} onChange={(v) => setAddress({ ...address, postal_code: v })} required readOnly />
              <Field label="Country" value={address.country} onChange={(v) => setAddress({ ...address, country: v })} required readOnly />
            </div>
            <p className="mt-4 text-xs text-muted-foreground">
              Search or pin your location to verify the address. Area, city, state, PIN, and country are filled from Google Maps only. Add only flat / floor / landmark manually.
            </p>
          </section>

          <section className="grid gap-4 sm:grid-cols-2">
            <InfoCard title="Estimated delivery" body="3–7 business days across India. You'll get tracking updates once your order ships." />
            <InfoCard title="Free shipping" body="Orders over ₹1,500 ship free. Standard shipping is ₹99." />
            <InfoCard title="Refund policy" body={<><Link to="/refund" className="underline">Full refund</Link> on unopened items within 7 days of delivery.</>} />
            <InfoCard title="Shipping details" body={<><Link to="/shipping" className="underline">Read our shipping policy</Link> for handling times & carriers.</>} />
          </section>
        </div>

        <aside className="h-fit rounded-3xl bg-card p-6 ring-1 ring-border/60">
          <h2 className="text-lg font-medium">Order summary</h2>
          <ul className="mt-4 divide-y divide-border/60">
            {detailedItems.map(({ product, qty, lineTotal }) => (
              <li key={product.slug} className="flex items-center gap-3 py-3">
                <img src={product.image} alt="" className="size-12 rounded-lg object-cover ring-1 ring-border" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{product.name}</p>
                  <p className="text-xs text-muted-foreground">Qty {qty}</p>
                </div>
                <p className="text-sm">{formatINR(lineTotal)}</p>
              </li>
            ))}
          </ul>
          <dl className="mt-4 space-y-2 border-t border-border/60 pt-4 text-sm">
            <Row label="Subtotal" value={formatINR(subtotal)} />
            <Row label="Shipping" value={shipping === 0 ? "Free" : formatINR(shipping)} />
            <div className="border-t border-border/60 pt-3"><Row label="Total" value={formatINR(total)} bold /></div>
          </dl>
          {error ? <p className="mt-4 rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p> : null}
          <button
            type="submit"
            disabled={loading}
            className="mt-5 inline-flex w-full items-center justify-center rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-[var(--bark)] disabled:opacity-60"
          >
            {loading ? "Processing…" : "Continue to payment"}
          </button>
          <p className="mt-3 text-center text-[10px] uppercase tracking-widest text-muted-foreground">Secured by Razorpay</p>
        </aside>
      </form>
    </div>
  );
}

function InfoCard({ title, body }: { title: string; body: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-card p-5 ring-1 ring-border/60">
      <p className="text-xs font-semibold uppercase tracking-widest text-accent">{title}</p>
      <p className="mt-2 text-sm text-foreground/85">{body}</p>
    </div>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <dt className={bold ? "font-semibold" : "text-muted-foreground"}>{label}</dt>
      <dd className={bold ? "font-semibold" : ""}>{value}</dd>
    </div>
  );
}

function Field(props: { label: string; value: string; onChange: (v: string) => void; type?: string; required?: boolean; readOnly?: boolean }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-xs font-medium uppercase tracking-widest text-muted-foreground">{props.label}</span>
      <input
        type={props.type ?? "text"}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        required={props.required}
        readOnly={props.readOnly}
        className="w-full rounded-full bg-background px-4 py-2.5 text-sm ring-1 ring-border transition-colors focus:outline-none focus:ring-2 focus:ring-primary read-only:bg-muted/50 read-only:text-muted-foreground"
      />
    </label>
  );
}
