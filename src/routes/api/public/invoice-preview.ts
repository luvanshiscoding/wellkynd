import { createFileRoute } from "@tanstack/react-router";

/** Dev-only sample invoice renderer (disabled in production). */
export const Route = createFileRoute("/api/public/invoice-preview")({
  // @ts-expect-error server routes are supported at runtime
  server: {
    handlers: {
      GET: async () => {
        if (process.env.NODE_ENV === "production") return new Response("Not found", { status: 404 });
        const { buildInvoicePdf } = await import("@/lib/invoice-pdf.server");
        const pdf = await buildInvoicePdf({
          kind: "invoice",
          orderNumber: "WK-00042",
          orderDate: "09 Sep 2026",
          razorpayOrderId: "order_Qk12ExampleId",
          razorpayPaymentId: "pay_Qk34ExamplePayment",
          customerName: "Aarav Sharma",
          customerEmail: "aarav@example.com",
          customerPhone: "+91 98765 43210",
          addressLines: ["12 Mohan Garden, Floor 2", "Uttam Nagar, New Delhi, 110059", "India"],
          items: [
            { slug: "advanced-biome-support", name: "Advanced Biome Support", qty: 2, price: 2499 },
            { slug: "calm-magnesium", name: "Calm Magnesium Blend", qty: 1, price: 1299 },
          ],
          subtotal: 6297,
          shipping: 0,
          total: 6297,
        });
        return new Response(pdf as unknown as BodyInit, { headers: { "content-type": "application/pdf" } });
      },
    },
  },
});
