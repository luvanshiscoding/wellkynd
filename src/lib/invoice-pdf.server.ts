import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { INVOICE_LOGO_PNG_BASE64 } from "./invoice-logo.data";
import { BUSINESS } from "./business";

export type InvoiceLine = { name: string; slug: string; qty: number; price: number };

export type InvoiceData = {
  kind: "invoice" | "credit-note";
  orderNumber: string;
  orderDate: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  refundId?: string | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  addressLines: string[];
  items: InvoiceLine[];
  subtotal: number;
  shipping: number;
  total: number;
};

const INK = rgb(0.09, 0.11, 0.1);
const MUTED = rgb(0.42, 0.45, 0.43);
const LINE = rgb(0.82, 0.84, 0.82);
const ACCENT = rgb(0.29, 0.44, 0.35);

function money(n: number) {
  return "Rs. " + n.toLocaleString("en-IN");
}

function ascii(s: string) {
  return (s ?? "").replace(/[^\x20-\x7E]/g, "");
}

export async function buildInvoicePdf(data: InvoiceData): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${data.kind === "invoice" ? "Invoice" : "Credit note"} ${data.orderNumber}`);
  pdf.setProducer(BUSINESS.name);
  pdf.setCreator(BUSINESS.name);

  const page = pdf.addPage([595.28, 841.89]); // A4
  const { width, height } = page.getSize();

  // Colored accent strip across the top of the page
  page.drawRectangle({ x: 0, y: height - 8, width, height: 8, color: ACCENT });

  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const M = 48;
  let y = height - M;

  const text = (
    s: string,
    x: number,
    yy: number,
    size = 10,
    f = font,
    color = INK,
  ) => page.drawText(ascii(s), { x, y: yy, size, font: f, color });

  const right = (s: string, xRight: number, yy: number, size = 10, f = font, color = INK) => {
    const w = f.widthOfTextAtSize(ascii(s), size);
    page.drawText(ascii(s), { x: xRight - w, y: yy, size, font: f, color });
  };

  // Header: logo + business name
  let brandX = M;
  try {
    const bin = atob(INVOICE_LOGO_PNG_BASE64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const img = await pdf.embedPng(bytes);
    const h = 44;
    const w = (img.width / img.height) * h;
    page.drawImage(img, { x: M, y: y - h, width: w, height: h });
    brandX = M + w + 12;
  } catch (err) {
    console.error("[invoice-pdf] logo embed failed", err);
  }

  // Brand name: big, bold, green, vertically centered against the logo
  text(BUSINESS.name, brandX, y - 30, 26, bold, ACCENT);
  right(data.kind === "invoice" ? "TAX INVOICE" : "CREDIT NOTE", width - M, y - 14, 15, bold, ACCENT);
  right(`No. ${data.orderNumber}`, width - M, y - 30, 10, font, MUTED);
  right(data.orderDate, width - M, y - 44, 10, font, MUTED);

  y -= 68;
  page.drawLine({ start: { x: M, y }, end: { x: width - M, y }, thickness: 1.2, color: ACCENT });
  y -= 24;


  // From / Bill to
  const colR = width / 2 + 10;
  text("From", M, y, 8, bold, MUTED);
  text("Billed to", colR, y, 8, bold, MUTED);
  y -= 15;

  const fromLines = [...BUSINESS.addressLines, BUSINESS.supportEmail, BUSINESS.supportPhone].filter(
    Boolean,
  ) as string[];
  const toLines = [
    data.customerName,
    ...data.addressLines,
    data.customerPhone,
    data.customerEmail,
  ].filter(Boolean);

  const rows = Math.max(fromLines.length, toLines.length);
  for (let i = 0; i < rows; i++) {
    if (fromLines[i]) text(fromLines[i], M, y - i * 13, 9.5, i === 0 ? bold : font);
    if (toLines[i]) text(toLines[i], colR, y - i * 13, 9.5, i === 0 ? bold : font);
  }
  y -= rows * 13 + 18;

  // Payment references
  page.drawRectangle({
    x: M,
    y: y - 46,
    width: width - M * 2,
    height: 46,
    color: rgb(0.96, 0.97, 0.96),
  });
  text("Order ID", M + 12, y - 16, 8, bold, MUTED);
  text(data.razorpayOrderId || "-", M + 12, y - 30, 9.5);
  text("Payment ID", colR, y - 16, 8, bold, MUTED);
  text(data.razorpayPaymentId || "-", colR, y - 30, 9.5);
  if (data.refundId) {
    text("Refund ID", colR, y - 42, 8, bold, MUTED);
    right(data.refundId, width - M, y - 42, 9, font, MUTED);
  }
  y -= 70;

  // Items table
  const qtyX = width - M - 210;
  const priceX = width - M - 110;
  const totalX = width - M;

  text("No.", M, y, 8, bold, MUTED);
  text("Item", M + 22, y, 8, bold, MUTED);
  right("Qty", qtyX + 20, y, 8, bold, MUTED);
  right("Unit price", priceX + 40, y, 8, bold, MUTED);
  right("Amount", totalX, y, 8, bold, MUTED);
  y -= 8;
  page.drawLine({ start: { x: M, y }, end: { x: width - M, y }, thickness: 0.8, color: LINE });
  y -= 18;

  for (const [idx, it] of data.items.entries()) {
    text(String(idx + 1), M, y, 10, font, MUTED);
    text(it.name, M + 22, y, 10);
    right(String(it.qty), qtyX + 20, y, 10);
    right(money(it.price), priceX + 40, y, 10);
    right(money(it.price * it.qty), totalX, y, 10);
    y -= 20;
    if (y < 200) break;
  }


  page.drawLine({ start: { x: M, y: y + 6 }, end: { x: width - M, y: y + 6 }, thickness: 0.8, color: LINE });
  y -= 8;

  // Totals (GST inclusive)
  const gstRate = BUSINESS.gstRatePercent;
  const taxable = Math.round(data.total / (1 + gstRate / 100));
  const gst = data.total - taxable;

  const totalRow = (label: string, value: string, strong = false) => {
    right(label, priceX + 40, y, strong ? 11 : 10, strong ? bold : font, strong ? INK : MUTED);
    right(value, totalX, y, strong ? 11 : 10, strong ? bold : font);
    y -= 18;
  };

  totalRow("Subtotal", money(data.subtotal));
  totalRow("Shipping", data.shipping > 0 ? money(data.shipping) : "Free");
  totalRow(`Taxable value`, money(taxable));
  totalRow(`GST @ ${gstRate}% (included)`, money(gst));
  y -= 4;
  totalRow(data.kind === "invoice" ? "Total paid" : "Amount refunded", money(data.total), true);

  // Footer
  const footY = 74;
  page.drawLine({ start: { x: M, y: footY + 34 }, end: { x: width - M, y: footY + 34 }, thickness: 0.8, color: LINE });
  text(
    data.kind === "invoice"
      ? "All amounts are in INR and inclusive of applicable GST. This is a computer-generated invoice and is valid without a signature."
      : "This credit note is issued against the order referenced above. Refunds are returned to the original payment method and are typically credited within 5-7 working days.",
    M,
    footY + 18,
    8,
    font,
    MUTED,
  );
  text(
    `For any assistance with this ${data.kind === "invoice" ? "invoice" : "credit note"}, please contact ${BUSINESS.supportEmail} quoting the order number above.`,
    M,
    footY + 5,
    8,
    font,
    MUTED,
  );

  return await pdf.save();
}
