import { products } from "./products";

export type StoredOrderLine = {
  slug: string;
  name: string;
  qty: number;
  price: number;
  lineTotal: number;
  image?: string;
};

export type StoredOrder = {
  orderId: string;
  paymentId: string;
  createdAt: number;
  subtotal: number;
  shipping: number;
  total: number;
  items: StoredOrderLine[];
};

export type OrderStage = {
  key: "placed" | "confirmed" | "packed" | "shipped" | "out_for_delivery" | "delivered";
  label: string;
  description: string;
  offsetHours: number;
};

export const ORDER_STAGES: OrderStage[] = [
  { key: "placed", label: "Order placed", description: "We've received your order.", offsetHours: 0 },
  { key: "confirmed", label: "Payment confirmed", description: "Your payment has been verified.", offsetHours: 1 },
  { key: "packed", label: "Packed", description: "Your apothecary items are hand-packed.", offsetHours: 24 },
  { key: "shipped", label: "Shipped", description: "Handed to the courier partner.", offsetHours: 48 },
  { key: "out_for_delivery", label: "Out for delivery", description: "Arriving today.", offsetHours: 120 },
  { key: "delivered", label: "Delivered", description: "Enjoy your ritual.", offsetHours: 144 },
];

const STORAGE_KEY = "pt.orders.v1";

export function loadOrders(): StoredOrder[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as StoredOrder[];
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch {
    return [];
  }
}

export function saveOrder(order: StoredOrder) {
  if (typeof window === "undefined") return;
  const existing = loadOrders();
  const next = [order, ...existing.filter((o) => o.orderId !== order.orderId)].slice(0, 50);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {}
}

export function getOrder(orderId: string): StoredOrder | null {
  return loadOrders().find((o) => o.orderId === orderId) ?? null;
}

export function buildOrderLines(items: { slug: string; qty: number }[]): StoredOrderLine[] {
  return items
    .map((i) => {
      const p = products.find((x) => x.slug === i.slug);
      if (!p) return null;
      return {
        slug: p.slug,
        name: p.name,
        qty: i.qty,
        price: p.price,
        lineTotal: p.price * i.qty,
        image: p.image,
      } as StoredOrderLine;
    })
    .filter((v): v is StoredOrderLine => v !== null);
}

export function currentStageIndex(order: StoredOrder, now = Date.now()): number {
  const hoursElapsed = (now - order.createdAt) / (1000 * 60 * 60);
  let idx = 0;
  for (let i = 0; i < ORDER_STAGES.length; i++) {
    if (hoursElapsed >= ORDER_STAGES[i].offsetHours) idx = i;
  }
  return idx;
}

export function estimatedDelivery(order: StoredOrder): Date {
  return new Date(order.createdAt + ORDER_STAGES[ORDER_STAGES.length - 1].offsetHours * 60 * 60 * 1000);
}

export function orderStatusLabel(order: StoredOrder, now = Date.now()): string {
  return ORDER_STAGES[currentStageIndex(order, now)].label;
}