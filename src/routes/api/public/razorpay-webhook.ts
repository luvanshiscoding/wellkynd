import { createFileRoute } from "@tanstack/react-router";
import { createHmac, timingSafeEqual } from "node:crypto";

type RazorpayEvent = {
  event?: string;
  payload?: {
    payment?: { entity?: { id?: string; order_id?: string; status?: string } };
    order?: { entity?: { id?: string; status?: string } };
    refund?: { entity?: { id?: string; order_id?: string; payment_id?: string; amount?: number; status?: string } };
  };
};


/**
 * Authoritative payment fulfilment.
 *
 * Razorpay retries this endpoint until it gets a 2xx, so a customer who pays
 * and immediately closes the browser still gets a persisted order. Fulfilment
 * runs through public.fulfill_paid_order, which is atomic and idempotent:
 * repeated deliveries never create a second order and never decrement stock
 * twice.
 */
export const Route = createFileRoute("/api/public/razorpay-webhook")({
  // @ts-expect-error server routes are supported at runtime
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
        if (!secret) {
          console.error("RAZORPAY_WEBHOOK_SECRET is not set");
          return new Response("Webhook not configured", { status: 500 });
        }

        const signature = request.headers.get("x-razorpay-signature");
        const body = await request.text();
        if (!signature) return new Response("Missing signature", { status: 401 });
        if (body.length > 200_000) return new Response("Payload too large", { status: 413 });

        const expected = createHmac("sha256", secret).update(body).digest("hex");
        const a = Buffer.from(expected);
        const b = Buffer.from(signature);
        if (a.length !== b.length || !timingSafeEqual(a, b)) {
          return new Response("Invalid signature", { status: 401 });
        }

        let event: RazorpayEvent;
        try {
          event = JSON.parse(body) as RazorpayEvent;
        } catch {
          return new Response("Bad payload", { status: 400 });
        }

        const name = event.event ?? "";
        const payment = event.payload?.payment?.entity;
        const orderEntity = event.payload?.order?.entity;
        const refund = event.payload?.refund?.entity;

        // Refund lifecycle: keep the order status in sync with Razorpay.
        if (name.startsWith("refund.")) {
          const refundOrderId = refund?.order_id ?? payment?.order_id ?? "";
          if (!refundOrderId) return new Response("ignored", { status: 200 });
          const refundStatus =
            name === "refund.processed"
              ? "processed"
              : name === "refund.failed"
                ? "failed"
                : "initiated";
          try {
            const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
            const { error } = await (supabaseAdmin as unknown as {
              rpc: (fn: string, args: Record<string, unknown>) => Promise<{ error: unknown }>;
            }).rpc("apply_order_refund", {
              _razorpay_order_id: refundOrderId,
              _refund_id: refund?.id ?? null,
              _refund_status: refundStatus,
              _amount_inr: refund?.amount != null ? Math.round(refund.amount / 100) : null,
            });
            if (error) {
              console.error("[razorpay-webhook] refund sync failed", error);
              return new Response("Refund sync failed", { status: 500 });
            }
            if (refundStatus === "processed") {
              try {
                const { sendOrderDocumentEmail } = await import("@/lib/invoice-email.server");
                await sendOrderDocumentEmail(refundOrderId, "credit-note");
              } catch (mailErr) {
                console.error("[razorpay-webhook] credit note email failed", mailErr);
              }
            }
          } catch (err) {
            console.error("[razorpay-webhook] refund sync error", err);
            return new Response("Refund sync failed", { status: 500 });
          }
          return new Response("ok", { status: 200 });
        }

        // Only successful-payment events fulfil an order.
        const isSuccess =
          name === "payment.captured" ||
          name === "order.paid" ||
          (name === "payment.authorized" && payment?.status === "captured");

        if (!isSuccess) {
          // Acknowledge everything else so Razorpay stops retrying.
          return new Response("ignored", { status: 200 });
        }


        const razorpayOrderId = payment?.order_id ?? orderEntity?.id ?? "";
        const razorpayPaymentId = payment?.id ?? "";
        if (!razorpayOrderId) {
          console.error("[razorpay-webhook] missing order id", name);
          return new Response("Missing order id", { status: 400 });
        }

        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { data, error } = await (supabaseAdmin as unknown as {
            rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
          }).rpc("fulfill_paid_order", {
            _razorpay_order_id: razorpayOrderId,
            _razorpay_payment_id: razorpayPaymentId,
            _source: "webhook",
          });

          if (error) {
            // 500 → Razorpay retries.
            console.error("[razorpay-webhook] fulfilment error", error);
            return new Response("Fulfilment failed", { status: 500 });
          }

          const result = (data ?? {}) as { ok?: boolean; error?: string; duplicate?: boolean; needs_review?: boolean };
          if (!result.ok) {
            if (result.error === "unknown_order") {
              // The checkout intent may not be committed yet — ask for a retry.
              console.error("[razorpay-webhook] no checkout intent for order");
              return new Response("Unknown order", { status: 409 });
            }
            return new Response("Fulfilment failed", { status: 500 });
          }

          try {
            const { sendOrderDocumentEmail } = await import("@/lib/invoice-email.server");
            await sendOrderDocumentEmail(razorpayOrderId, "invoice");
          } catch (mailErr) {
            console.error("[razorpay-webhook] invoice email failed", mailErr);
          }

          if (result.needs_review) {
            console.error("[razorpay-webhook] order paid but stock unavailable — flagged for review");
          }
          return new Response("ok", { status: 200 });
        } catch (err) {
          console.error("[razorpay-webhook] unexpected error", err);
          return new Response("Fulfilment failed", { status: 500 });
        }
      },
    },
  },
});
