# Cancellation requests + automatic Razorpay refunds

Yes — this can be fully controlled from the admin panel. Today "Request cancellation" instantly sets the order to `cancelled` in the database and no money moves. This plan turns it into a real request → approval → refund flow, with Razorpay doing the actual money return and the order status updating itself.

## How it will work

1. Customer opens their order and clicks **Request cancellation** (only while the order is Paid or Packed).
2. The order moves to **Cancellation requested**. Nothing is refunded yet.
3. Admin sees a highlighted row in Admin → Orders with **Approve refund** / **Decline** buttons.
4. On approve, the site calls Razorpay to refund that payment (full amount by default).
5. The order shows **Refund in progress**, and when Razorpay confirms the refund it flips to **Refunded** on its own. Stock for the items is returned.
6. On decline, the order goes back to its previous status with an optional note the customer can see.

Admins can still trigger a refund directly on any paid order without a customer request.

## Order statuses after this change

`paid → packed → shipped → delivered`, plus `cancellation_requested`, `refund_initiated`, `refunded`, `cancelled` (cancelled = no payment captured / refund not applicable).

## Recommended Razorpay webhook events for this store

Essential
- `payment.captured` — money received; creates/fulfils the order (already handled)
- `payment.failed` — mark the attempt failed, free reserved stock
- `order.paid` — safety net for the captured event (already handled)
- `refund.processed` — refund actually settled → set order to `refunded`
- `refund.failed` — refund bounced → flag for admin follow-up

Useful
- `refund.created` — confirms the refund was accepted (sets `refund_initiated`)
- `payment.authorized` — for the auth-then-capture case
- `payment.dispute.created` — chargeback alert

Not needed: subscription, settlement, virtual-account, and payment-link events.

Same endpoint as today (`/api/public/razorpay-webhook`), same signing secret; test and live webhooks are configured separately in Razorpay.

## Technical details

Database (added to `supabase/security-hardening.sql`, idempotent, no data loss):
- `orders`: add `refund_id text`, `refund_amount_inr integer`, `cancellation_reason text`, `cancellation_requested_at timestamptz`, `refund_status text`.
- Relax the status check/enum to include `cancellation_requested` and `refund_initiated`; `status_history` trigger keeps recording transitions.
- New security-definer RPC `request_order_cancellation(_order_id, _reason)` — caller must own the order and it must be in `paid`/`packed`.
- New RPC `apply_order_refund(_razorpay_order_id, _refund_id, _status, _amount)` — idempotent, called by the webhook; sets `refunded` and restores stock exactly once (mirrors `fulfill_paid_order`).

Server functions:
- `src/lib/user-orders.functions.ts`: replace `cancelMyOrder`'s direct admin update with the `request_order_cancellation` RPC (rate-limited).
- `src/lib/admin.functions.ts`: add `adminRefundOrder({ id, amountInr? })` — verifies admin, loads the order, POSTs to `https://api.razorpay.com/v1/payments/{payment_id}/refund` with Basic auth from `RAZORPAY_KEY_ID`/`RAZORPAY_KEY_SECRET`, sends `speed: "normal"` and an idempotency-style receipt, stores `refund_id`, sets `refund_initiated`. Add `adminDeclineCancellation({ id, note? })`.
- `src/routes/api/public/razorpay-webhook.ts`: handle `refund.created` / `refund.processed` / `refund.failed` / `payment.failed` via `apply_order_refund`; keep signature verification and 2xx-on-ignored behaviour.

UI:
- `src/routes/_authenticated/orders.$id.tsx`: cancellation button now submits a request with an optional reason; new timeline states for requested / refund in progress / refunded.
- `src/routes/_authenticated/admin.orders.tsx`: highlight rows awaiting approval, add Approve refund / Decline actions with confirmation, show refund id and amount.

Notes: refunds work identically in Razorpay test mode, so this can be verified before going live. Partial refunds are supported by the same endpoint — the admin action defaults to the full amount with an optional lower amount field.
