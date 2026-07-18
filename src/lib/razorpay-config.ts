// Razorpay publishable key id — safe to expose in the browser.
// The secret key stays server-only in RAZORPAY_KEY_SECRET.
export const RAZORPAY_KEY_ID =
  import.meta.env.VITE_RAZORPAY_KEY_ID ||
  "";
