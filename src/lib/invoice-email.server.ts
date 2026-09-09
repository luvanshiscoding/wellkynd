import { BUSINESS } from "./business";
import { buildInvoicePdf, type InvoiceData } from "./invoice-pdf.server";

type OrderRow = {
  id: string;
  order_number: number | null;
  razorpay_order_id: string;
  razorpay_payment_id: string | null;
  refund_id?: string | null;
  refund_amount_inr?: number | null;
  subtotal_inr: number;
  shipping_inr: number;
  total_inr: number;
  items: { slug: string; qty: number; price?: number; name?: string }[] | null;
  address: Record<string, string | null> | null;
  customer_email: string | null;
  created_at: string;
};

const RESEND_ENDPOINT = "https://api.resend.com/emails";

function fromAddress() {
  return process.env.INVOICE_FROM_EMAIL || `${BUSINESS.name} <onboarding@resend.dev>`;
}

function money(n: number) {
  return "Rs. " + n.toLocaleString("en-IN");
}

function esc(s: string) {
  return String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string,
  );
}

function orderLabel(n: number | null) {
  return n != null ? "WK-" + String(n).padStart(5, "0") : "WK-PENDING";
}

function toBase64(bytes: Uint8Array) {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

function emailHtml(kind: "invoice" | "credit-note", d: InvoiceData) {
  const rows = d.items
    .map(
      (i) =>
        `<tr><td style="padding:8px 0;color:#15201a">${esc(i.name)} <span style="color:#6b7a70">x${i.qty}</span></td><td align="right" style="padding:8px 0;color:#15201a">${money(i.price * i.qty)}</td></tr>`,
    )
    .join("");
  const heading =
    kind === "invoice" ? "Your order is confirmed" : "Your refund has been processed";
  const intro =
    kind === "invoice"
      ? `Dear ${esc(d.customerName || "Customer")},<br/><br/>Thank you for shopping with ${esc(BUSINESS.name)}. We are pleased to confirm that your payment has been received and your order is now being prepared for dispatch. A tax invoice for this purchase is attached to this email as a PDF for your records.`
      : `Dear ${esc(d.customerName || "Customer")},<br/><br/>We have processed the refund for the order referenced below. The amount will be credited to your original payment method, typically within 5-7 working days depending on your bank. A credit note is attached to this email as a PDF for your records.`;
  const closing =
    kind === "invoice"
      ? "You will receive a further update as soon as your order is dispatched. Please retain this email and the attached invoice for warranty, returns and accounting purposes."
      : "Should the amount not appear in your account after 7 working days, please reply to this email with your order number and we will follow it up with the payment provider on your behalf.";
  return `<!doctype html><html><body style="margin:0;background:#f6f7f5;font-family:Helvetica,Arial,sans-serif">
  <div style="max-width:560px;margin:0 auto;padding:32px 20px">
    <div style="background:#ffffff;border:1px solid #e4e8e4;border-radius:16px;padding:28px">
      <div style="font-size:20px;font-weight:700;color:#2b5340">${esc(BUSINESS.name)}</div>
      <h1 style="font-size:19px;margin:20px 0 6px;color:#15201a">${heading}</h1>
      <p style="margin:0 0 18px;color:#54615a;font-size:14px;line-height:1.5">${intro}</p>
      <table style="width:100%;font-size:13px;border-collapse:collapse">
        <tr><td style="color:#6b7a70;padding:3px 0">Invoice no.</td><td align="right" style="color:#15201a">${esc(d.orderNumber)}</td></tr>
        <tr><td style="color:#6b7a70;padding:3px 0">Order ID</td><td align="right" style="color:#15201a">${esc(d.razorpayOrderId)}</td></tr>
        <tr><td style="color:#6b7a70;padding:3px 0">Payment ID</td><td align="right" style="color:#15201a">${esc(d.razorpayPaymentId)}</td></tr>
        ${d.refundId ? `<tr><td style="color:#6b7a70;padding:3px 0">Refund ID</td><td align="right" style="color:#15201a">${esc(d.refundId)}</td></tr>` : ""}
      </table>
      <hr style="border:none;border-top:1px solid #e4e8e4;margin:18px 0"/>
      <table style="width:100%;font-size:13px;border-collapse:collapse">${rows}
        <tr><td style="padding-top:14px;font-weight:700;color:#15201a">${kind === "invoice" ? "Total paid" : "Refunded"}</td><td align="right" style="padding-top:14px;font-weight:700;color:#15201a">${money(d.total)}</td></tr>
      </table>
      <hr style="border:none;border-top:1px solid #e4e8e4;margin:18px 0"/>
      <p style="margin:0;color:#6b7a70;font-size:12px;line-height:1.6">
        ${esc(d.customerName)}<br/>${d.addressLines.map(esc).join("<br/>")}
      </p>
      <p style="margin:16px 0 0;color:#54615a;font-size:12.5px;line-height:1.6">${closing}</p>
      <p style="margin:16px 0 0;color:#54615a;font-size:12.5px;line-height:1.6">For any assistance, please write to <a href="mailto:${esc(BUSINESS.supportEmail)}" style="color:#2b5340">${esc(BUSINESS.supportEmail)}</a> quoting your order number. Our team will respond within one business day.</p>
      <p style="margin:16px 0 0;color:#54615a;font-size:12.5px;line-height:1.6">Warm regards,<br/><strong style="color:#15201a">Customer Care Team</strong><br/>${esc(BUSINESS.name)}</p>
      <p style="margin:18px 0 0;color:#93a099;font-size:11px;line-height:1.6">This is an automated message sent in connection with your order. Amounts are shown in INR and are inclusive of applicable taxes.</p>
    </div>
  </div></body></html>`;
}

function toInvoiceData(order: OrderRow, kind: "invoice" | "credit-note"): InvoiceData {
  const a = order.address ?? {};
  const items = (order.items ?? []).map((i) => ({
    slug: i.slug,
    name: i.name || i.slug.replace(/-/g, " "),
    qty: i.qty,
    price: Number(i.price ?? 0),
  }));
  const amount =
    kind === "credit-note" && order.refund_amount_inr != null
      ? order.refund_amount_inr
      : order.total_inr;
  return {
    kind,
    orderNumber: orderLabel(order.order_number),
    orderDate: new Date(order.created_at).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }),
    razorpayOrderId: order.razorpay_order_id,
    razorpayPaymentId: order.razorpay_payment_id ?? "",
    refundId: kind === "credit-note" ? (order.refund_id ?? null) : null,
    customerName: String(a["full_name"] ?? "Customer"),
    customerEmail: order.customer_email ?? "",
    customerPhone: String(a["phone"] ?? ""),
    addressLines: [
      a["line1"],
      a["line2"],
      [a["city"], a["state"], a["postal_code"]].filter(Boolean).join(", "),
      a["country"],
    ].filter(Boolean) as string[],
    items,
    subtotal: order.subtotal_inr,
    shipping: order.shipping_inr,
    total: amount,
  };
}

/**
 * Sends the order invoice (or refund credit note) with a PDF attachment.
 * Idempotent: `claim_order_email` in the database allows exactly one send per
 * order per kind, so webhook retries never send twice.
 */
export async function sendOrderDocumentEmail(
  razorpayOrderId: string,
  kind: "invoice" | "credit-note",
): Promise<{ sent: boolean; reason?: string }> {
  const skip = (reason: string) => {
    console.error(`[invoice-email] not sent (${reason}) for ${razorpayOrderId} / ${kind}`);
    return { sent: false, reason };
  };

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return skip("no_api_key");

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin as unknown as {
    from: (t: string) => {
      select: (c: string) => {
        eq: (c: string, v: string) => { maybeSingle: () => Promise<{ data: unknown; error: unknown }> };
      };
    };
    rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
  };

  const { data, error } = await db
    .from("orders")
    .select(
      "id, order_number, razorpay_order_id, razorpay_payment_id, refund_id, refund_amount_inr, subtotal_inr, shipping_inr, total_inr, items, address, customer_email, created_at",
    )
    .eq("razorpay_order_id", razorpayOrderId)
    .maybeSingle();
  if (error || !data) return skip("order_not_found");

  const order = data as OrderRow;
  const to = order.customer_email;
  if (!to) return skip("no_recipient");

  // Claim the send slot first — prevents duplicates on gateway retries.
  const { data: claimed, error: claimErr } = await db.rpc("claim_order_email", {
    _order_id: order.id,
    _kind: kind,
  });
  if (claimErr) return skip("claim_failed");
  if (claimed !== true) return skip("already_sent");

  const invoice = toInvoiceData(order, kind);
  const pdf = await buildInvoicePdf(invoice);
  const filename = `${kind === "invoice" ? "Invoice" : "Credit-note"}-${invoice.orderNumber}.pdf`;

  const res = await fetch(RESEND_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      from: fromAddress(),
      to: [to],
      subject:
        kind === "invoice"
          ? `Order confirmed - Tax invoice ${invoice.orderNumber} | ${BUSINESS.name}`
          : `Refund processed - Credit note ${invoice.orderNumber} | ${BUSINESS.name}`,
      html: emailHtml(kind, invoice),
      attachments: [{ filename, content: toBase64(pdf) }],
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    console.error(`[invoice-email] Resend failed [${res.status}]: ${body}`);
    // Release the claim so a retry can send it later.
    await db.rpc("release_order_email", { _order_id: order.id, _kind: kind });
    return skip(`resend_${res.status}: ${body.slice(0, 200)}`);
  }

  return { sent: true };
}
