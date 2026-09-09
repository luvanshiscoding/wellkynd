import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { supabase } from "@/integrations/supabase/client";
import { mergeGuestTracking, trackShopEvent } from "./tracking.functions";

export type CookieChoice = "accepted" | "declined" | null;
export type ShopEventType = "add_to_cart" | "add_to_wishlist";

const COOKIE_KEY = "wk.cookie.consent.v1";
const GUEST_KEY = "wk.guest.session.v1";
const PROMO_KEY = "wk.promo.v1";
const DISMISS_DAYS = 30;

type PromoState = { claimed?: boolean; dismissedUntil?: number };

function readPromo(): PromoState {
  try {
    const raw = localStorage.getItem(PROMO_KEY);
    return raw ? (JSON.parse(raw) as PromoState) : {};
  } catch {
    return {};
  }
}

function writePromo(next: PromoState) {
  try {
    localStorage.setItem(PROMO_KEY, JSON.stringify(next));
  } catch {}
}

function getGuestSessionId(): string {
  try {
    const existing = localStorage.getItem(GUEST_KEY);
    if (existing) return existing;
    const id =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `g_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(GUEST_KEY, id);
    return id;
  } catch {
    return "";
  }
}

type MarketingContextValue = {
  cookieChoice: CookieChoice;
  acceptCookies: () => void;
  declineCookies: () => void;
  /** Fires a marketing/analytics event — silently ignored without cookie consent. */
  track: (eventType: ShopEventType, productSlug: string, qty?: number) => void;
  /**
   * Runs `action`, unless this visitor should first see the 10%-off offer.
   * In that case the action is held and replayed once the popup closes.
   */
  guard: (action: () => void) => void;
  promoOpen: boolean;
  closePromo: (options?: { dismissForDays?: boolean }) => void;
  markPromoClaimed: () => void;
};

const MarketingContext = createContext<MarketingContextValue | null>(null);

export function useMarketing() {
  const ctx = useContext(MarketingContext);
  if (!ctx) throw new Error("useMarketing must be used inside MarketingProvider");
  return ctx;
}

export function MarketingProvider({ children }: { children: ReactNode }) {
  const [cookieChoice, setCookieChoice] = useState<CookieChoice>(null);
  const [hydrated, setHydrated] = useState(false);
  const [promoOpen, setPromoOpen] = useState(false);
  const [consentOnFile, setConsentOnFile] = useState(false);
  const pendingAction = useRef<(() => void) | null>(null);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(COOKIE_KEY);
      if (stored === "accepted" || stored === "declined") setCookieChoice(stored);
    } catch {}
    setHydrated(true);
  }, []);

  // Signed-in visitors who already opted in never see the offer popup again,
  // and their guest browsing history is attached to the account.
  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;

    async function sync(userId: string) {
      const { data } = await supabase
        .from("profiles")
        .select("email_marketing_consent")
        .eq("id", userId)
        .maybeSingle();
      if (cancelled) return;
      const consented = Boolean((data as { email_marketing_consent?: boolean } | null)?.email_marketing_consent);
      setConsentOnFile(consented);
      const guestId = getGuestSessionId();
      if (guestId) {
        try {
          await mergeGuestTracking({ data: { guestSessionId: guestId } });
        } catch {}
      }
    }

    void (async () => {
      const { data } = await supabase.auth.getSession();
      const uid = data.session?.user?.id;
      if (uid) void sync(uid);
    })();

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session?.user?.id) void sync(session.user.id);
      if (event === "SIGNED_OUT") setConsentOnFile(false);
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, [hydrated]);

  const track = useCallback<MarketingContextValue["track"]>(
    (eventType, productSlug, qty = 1) => {
      // Privacy gate: no tracking at all unless "Accept All" was chosen.
      if (cookieChoice !== "accepted") return;
      void trackShopEvent({
        data: { eventType, productSlug, qty, guestSessionId: getGuestSessionId() },
      }).catch(() => {});
    },
    [cookieChoice],
  );

  const shouldShowPromo = useCallback(() => {
    if (consentOnFile) return false;
    const state = readPromo();
    if (state.claimed) return false;
    if (state.dismissedUntil && Date.now() < state.dismissedUntil) return false;
    return true;
  }, [consentOnFile]);

  const guard = useCallback<MarketingContextValue["guard"]>(
    (action) => {
      if (!hydrated || !shouldShowPromo()) {
        action();
        return;
      }
      pendingAction.current = action;
      setPromoOpen(true);
    },
    [hydrated, shouldShowPromo],
  );

  const closePromo = useCallback<MarketingContextValue["closePromo"]>((options) => {
    setPromoOpen(false);
    if (options?.dismissForDays) {
      writePromo({ ...readPromo(), dismissedUntil: Date.now() + DISMISS_DAYS * 24 * 60 * 60 * 1000 });
    }
    const action = pendingAction.current;
    pendingAction.current = null;
    action?.();
  }, []);

  const markPromoClaimed = useCallback(() => {
    writePromo({ ...readPromo(), claimed: true });
    setConsentOnFile(true);
  }, []);

  const acceptCookies = useCallback(() => {
    setCookieChoice("accepted");
    try {
      localStorage.setItem(COOKIE_KEY, "accepted");
    } catch {}
  }, []);

  const declineCookies = useCallback(() => {
    setCookieChoice("declined");
    try {
      localStorage.setItem(COOKIE_KEY, "declined");
    } catch {}
  }, []);

  const value = useMemo<MarketingContextValue>(
    () => ({
      cookieChoice,
      acceptCookies,
      declineCookies,
      track,
      guard,
      promoOpen,
      closePromo,
      markPromoClaimed,
    }),
    [cookieChoice, acceptCookies, declineCookies, track, guard, promoOpen, closePromo, markPromoClaimed],
  );

  return <MarketingContext.Provider value={value}>{children}</MarketingContext.Provider>;
}
