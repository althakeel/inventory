"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge, Button, PageHeader, Panel, Td, Th } from "@/components/ui";
import { formatDate, formatNumber } from "@/lib/format";
import { SALES_ORDER_META, salesOrderUnits } from "@/lib/model";
import { useStore } from "@/lib/store";
import type { SalesOrderStatus } from "@/lib/types";

export function ShipmentsScreen() {
  const { state, dispatch, busy } = useStore();
  const [stage, setStage] = useState<SalesOrderStatus | "all">("confirmed");

  if (!state) return null;

  const counts = {
    confirmed: state.salesOrders.filter((o) => o.status === "confirmed").length,
    packed: state.salesOrders.filter((o) => o.status === "packed").length,
    shipped: state.salesOrders.filter((o) => o.status === "shipped").length,
    delivered: state.salesOrders.filter((o) => o.status === "delivered").length,
    cancelled: state.salesOrders.filter((o) => o.status === "cancelled").length,
  };

  const rows = state.salesOrders.filter((o) => (stage === "all" ? true : o.status === stage));

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Zoho Inventory · Fulfillment"
        title="Packages, Shipments & Returns"
        description="Pack confirmed orders, dispatch shipments with courier tracking, and monitor delivered or returned orders."
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {(
          [
            ["confirmed", "To Pack", counts.confirmed, "Ready for warehouse"],
            ["packed", "Packed", counts.packed, "Awaiting courier"],
            ["shipped", "In Transit", counts.shipped, "Shipped to customer"],
            ["delivered", "Delivered", counts.delivered, "Completed"],
            ["cancelled", "Returns / Cancelled", counts.cancelled, "Returned or void"],
          ] as const
        ).map(([id, label, count, hint]) => (
          <button
            key={id}
            type="button"
            onClick={() => setStage(id)}
            className={`rounded-2xl border p-4 text-left transition ${
              stage === id ? "border-accent bg-[#eef5ff]" : "border-line bg-white hover:bg-[#fafbfd]"
            }`}
          >
            <p className="text-xs text-muted">{label}</p>
            <p className="mt-1.5 text-2xl font-semibold tabular-nums text-ink">{formatNumber(count)}</p>
            <p className="mt-1 text-[11px] text-muted">{hint}</p>
          </button>
        ))}
      </div>

      <Panel title={`Fulfillment queue (${rows.length})`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-[13px]">
            <thead className="bg-[#f7f8fb] text-[11px] uppercase tracking-wide text-muted">
              <tr>
                <Th>Package / Order</Th>
                <Th>Date</Th>
                <Th>Customer</Th>
                <Th>Units</Th>
                <Th>Carrier / Tracking</Th>
                <Th>Status</Th>
                <Th>Action</Th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <Td colSpan={7} className="py-8 text-center text-muted">
                    No orders in this fulfillment stage.
                  </Td>
                </tr>
              ) : (
                rows.slice(0, 100).map((order) => {
                  const meta = SALES_ORDER_META[order.status];
                  return (
                    <tr key={order.id} className="border-t border-line hover:bg-[#f5f9ff]">
                      <Td>
                        <Link href={`/sales-orders/${order.id}`} className="font-semibold text-info hover:underline">
                          PKG-{order.id.replace(/^SO-/, "")}
                        </Link>
                        <p className="font-mono text-[11px] text-muted">{order.externalOrderNumber}</p>
                      </Td>
                      <Td className="text-xs text-muted">{formatDate(order.createdAt)}</Td>
                      <Td>
                        <p className="font-medium text-ink">{order.customerName}</p>
                        <p className="max-w-[220px] truncate text-[11px] text-muted">{order.shippingAddress || "—"}</p>
                      </Td>
                      <Td className="tabular-nums font-medium">{salesOrderUnits(order)}</Td>
                      <Td className="font-mono text-xs text-muted">
                        {order.carrier || order.trackingNumber ? `${order.carrier ?? ""} ${order.trackingNumber ?? ""}` : "—"}
                      </Td>
                      <Td>
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                      </Td>
                      <Td>
                        {order.status === "confirmed" ? (
                          <Button
                            type="button"
                            variant="secondary"
                            disabled={busy}
                            onClick={() =>
                              void dispatch({ type: "updateSalesOrderStatus", salesOrderId: order.id, status: "packed" })
                            }
                          >
                            Pack
                          </Button>
                        ) : order.status === "packed" ? (
                          <Button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void dispatch({
                                type: "updateSalesOrderStatus",
                                salesOrderId: order.id,
                                status: "shipped",
                                carrier: "Waslah",
                              })
                            }
                          >
                            Ship
                          </Button>
                        ) : order.status === "shipped" ? (
                          <Button
                            type="button"
                            variant="secondary"
                            disabled={busy}
                            onClick={() =>
                              void dispatch({ type: "updateSalesOrderStatus", salesOrderId: order.id, status: "delivered" })
                            }
                          >
                            Delivered
                          </Button>
                        ) : (
                          <Link href={`/sales-orders/${order.id}`} className="text-xs text-muted hover:text-ink">
                            View
                          </Link>
                        )}
                      </Td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
