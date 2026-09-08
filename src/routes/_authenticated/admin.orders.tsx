import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  adminDeclineCancellation,
  adminListOrders,
  adminRefundOrder,
  adminUpdateOrderStatus,
} from "@/lib/admin.functions";
import { formatINR } from "@/lib/products";

export const Route = createFileRoute("/_authenticated/admin/orders")({
  head: () => ({ meta: [{ title: "Admin — Orders" }, { name: "robots", content: "noindex" }] }),
  component: AdminOrders,
});

const STATUSES = [
  "paid",
  "packed",
  "shipped",
  "delivered",
  "cancellation_requested",
  "refund_initiated",
  "refunded",
  "cancelled",
] as const;

function AdminOrders() {
  const qc = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin", "orders"],
    queryFn: () => adminListOrders(),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin", "orders"] });
  const setStatus = useMutation({
    mutationFn: (v: { id: string; status: typeof STATUSES[number] }) =>
      adminUpdateOrderStatus({ data: v }),
    onSuccess: () => refresh(),
  });
  const refund = useMutation({
    mutationFn: (id: string) => adminRefundOrder({ data: { id } }),
    onMutate: (id: string) => {
      setActionError(null);
      setBusyId(id);
    },
    onError: (e: unknown) => setActionError((e as Error).message),
    onSettled: () => {
      setBusyId(null);
      refresh();
    },
  });
  const decline = useMutation({
    mutationFn: (id: string) => adminDeclineCancellation({ data: { id } }),
    onMutate: (id: string) => {
      setActionError(null);
      setBusyId(id);
    },
    onError: (e: unknown) => setActionError((e as Error).message),
    onSettled: () => {
      setBusyId(null);
      refresh();
    },
  });

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (error) return <p className="text-sm text-destructive">{(error as Error).message}</p>;

  const orders = data?.orders ?? [];
  if (orders.length === 0) return <p className="text-sm text-muted-foreground">No orders yet.</p>;


  return (
    <div className="overflow-x-auto rounded-2xl ring-1 ring-border/60">
      <table className="w-full text-sm">
        <thead className="bg-muted/50 text-left text-xs uppercase tracking-widest">
          <tr>
            <th className="p-3">Order #</th>
            <th className="p-3">When</th>
            <th className="p-3">Customer</th>
            <th className="p-3">Items</th>
            <th className="p-3">Payment</th>
            <th className="p-3">Total</th>
            <th className="p-3">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/50">
          {orders.map((o: any) => (
            <tr key={o.id}>
              <td className="p-3 font-mono text-xs">{o.order_number != null ? "#" + String(o.order_number).padStart(5, "0") : "—"}</td>
              <td className="p-3 text-xs text-muted-foreground">{new Date(o.created_at).toLocaleString()}</td>
              <td className="p-3">
                <div className="font-medium">{o.address?.full_name ?? "—"}</div>
                <div className="text-xs text-muted-foreground">{o.customer_email ?? o.address?.phone ?? ""}</div>
                <div className="text-xs text-muted-foreground">{o.address?.city}, {o.address?.state}</div>
              </td>
              <td className="p-3 text-xs">
                {(o.items ?? []).map((i: any) => `${i.slug} × ${i.qty}`).join(", ")}
              </td>
              <td className="p-3 text-xs">
                <div className="font-mono">{o.razorpay_payment_id}</div>
                <div className="font-mono text-muted-foreground">{o.razorpay_order_id}</div>
              </td>
              <td className="p-3 font-medium">{formatINR(o.total_inr)}</td>
              <td className="p-3">
                <select
                  value={o.status}
                  disabled={setStatus.isPending}
                  onChange={(e) => setStatus.mutate({ id: o.id, status: e.target.value as typeof STATUSES[number] })}
                  className="rounded-lg bg-background px-2 py-1 text-xs ring-1 ring-border"
                >
                  {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}