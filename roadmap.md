# Roadmap

- [x] Invoice/credit-note PDF generator (pdf-lib, Wellkynd logo + business details)
- [x] HTML receipt email + Resend send helper with idempotent claim
- [x] Hook sends into payment confirmation + Razorpay webhook (invoice, credit note)
- [x] supabase/invoice-emails.sql (claim/release functions) — user must run in SQL editor
- [ ] RESEND_API_KEY secret — blocker: waiting on user (form was interrupted; Supabase SMTP path cannot send attachments)
- [ ] INVOICE_FROM_EMAIL (optional) — needed only once a sending domain is verified in Resend
- [ ] User fills real business address/support email in src/lib/business.ts (placeholders now)
- [x] Dark mode with saved preference, system default, and header toggle
