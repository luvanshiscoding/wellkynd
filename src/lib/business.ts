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
