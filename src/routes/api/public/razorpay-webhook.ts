import { createFileRoute } from "@tanstack/react-router";
import { createHmac, timingSafeEqual } from "node:crypto";

export const Route = createFileRoute("/api/public/razorpay-webhook")({
  // @ts-expect-error server routes are supported at runtime but not in current type defs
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

        const expected = createHmac("sha256", secret).update(body).digest("hex");
        const a = Buffer.from(expected);
        const b = Buffer.from(signature);
        if (a.length !== b.length || !timingSafeEqual(a, b)) {
          return new Response("Invalid signature", { status: 401 });
        }

        try {
          const event = JSON.parse(body) as { event: string; payload: unknown };
          console.log("[razorpay-webhook]", event.event);
          // Extend here: persist orders, send emails, etc.
        } catch (err) {
          console.error("Bad webhook payload", err);
          return new Response("Bad payload", { status: 400 });
        }

        return new Response("ok", { status: 200 });
      },
    },
  },
});