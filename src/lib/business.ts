/**
 * Business identity printed on invoices and receipt emails.
 * Update these values with your registered details before going live.
 */
export const BUSINESS = {
  name: "Wellkynd",
  addressLines: [
    "Wellkynd",
    "[Street address]",
    "[City, State PIN]",
    "India",
  ],
  supportEmail: "support@wellkynd.com",
  supportPhone: "",
  /** GST is treated as already included in the displayed prices. */
  gstRatePercent: 18,
} as const;

/** Sender used for transactional email. Must be verified in Resend. */
export const EMAIL_FROM =
  process.env.INVOICE_FROM_EMAIL || "Wellkynd <onboarding@resend.dev>";
