"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge, Button, Dialog, PageHeader, Panel, Td, Th } from "@/components/ui";
import { formatDate, formatMoney } from "@/lib/format";
import { findSupplier, orderTotal, salesOrderTotal } from "@/lib/model";
import { useStore } from "@/lib/store";
import type { SalesOrder } from "@/lib/types";

export function InvoicesScreen() {
  const { state } = useStore();
  const [tab, setTab] = useState<"invoices" | "bills">("invoices");
  const [previewOrder, setPreviewOrder] = useState<SalesOrder | null>(null);

  if (!state) return null;

  const salesTotal = state.salesOrders
    .filter((o) => o.status !== "cancelled")
    .reduce((s, o) => s + salesOrderTotal(o), 0);
  const paidTotal = state.salesOrders
    .filter((o) => o.status !== "cancelled" && o.paymentStatus === "paid")
    .reduce((s, o) => s + salesOrderTotal(o), 0);
  const codTotal = state.salesOrders
    .filter((o) => o.status !== "cancelled" && o.paymentStatus === "cod")
    .reduce((s, o) => s + salesOrderTotal(o), 0);
  const billsTotal = state.orders.reduce((s, o) => s + orderTotal(o), 0);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Zoho Books · Finance"
        title="Invoices, Bills & Payments"
        description="Sales invoices generated from store1920.com orders and vendor bills linked to purchase orders."
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Total invoiced", value: formatMoney(salesTotal), hint: `${state.salesOrders.length} sales invoices` },
          { label: "Paid online", value: formatMoney(paidTotal), hint: "Settled" },
          { label: "COD receivable", value: formatMoney(codTotal), hint: "Cash on delivery" },
          { label: "Vendor bills (POs)", value: formatMoney(billsTotal), hint: `${state.orders.length} purchase orders` },
        ].map((card) => (
          <div key={card.label} className="rounded-2xl border border-line bg-white p-4">
            <p className="text-xs text-muted">{card.label}</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-ink">{card.value}</p>
            <p className="mt-1 text-xs text-muted">{card.hint}</p>
          </div>
        ))}
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setTab("invoices")}
          className={`rounded-full px-4 py-1.5 text-xs font-medium ${
            tab === "invoices" ? "bg-[#141a33] text-white" : "bg-white text-muted ring-1 ring-black/5"
          }`}
        >
          Sales Invoices ({state.salesOrders.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("bills")}
          className={`rounded-full px-4 py-1.5 text-xs font-medium ${
            tab === "bills" ? "bg-[#141a33] text-white" : "bg-white text-muted ring-1 ring-black/5"
          }`}
        >
          Vendor Bills ({state.orders.length})
        </button>
      </div>

      {tab === "invoices" ? (
        <Panel>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-[13px]">
              <thead className="bg-[#f7f8fb] text-[11px] uppercase tracking-wide text-muted">
                <tr>
                  <Th>Invoice #</Th>
                  <Th>Date</Th>
                  <Th>Customer</Th>
                  <Th>Order Ref</Th>
                  <Th>Payment</Th>
                  <Th>Amount</Th>
                  <Th>PDF / Print</Th>
                </tr>
              </thead>
              <tbody>
                {state.salesOrders.slice(0, 100).map((order) => (
                  <tr key={order.id} className="border-t border-line hover:bg-[#f5f9ff]">
                    <Td className="font-mono font-semibold text-ink">INV-{order.id.replace(/^SO-/, "")}</Td>
                    <Td className="text-xs text-muted">{formatDate(order.createdAt)}</Td>
                    <Td className="font-medium text-ink">{order.customerName}</Td>
                    <Td>
                      <Link href={`/sales-orders/${order.id}`} className="text-xs text-info hover:underline">
                        {order.externalOrderNumber}
                      </Link>
                    </Td>
                    <Td>
                      <Badge tone={order.paymentStatus === "paid" ? "good" : order.paymentStatus === "cod" ? "warn" : "neutral"}>
                        {order.paymentStatus.toUpperCase()}
                      </Badge>
                    </Td>
                    <Td className="tabular-nums font-semibold">{formatMoney(salesOrderTotal(order))}</Td>
                    <Td>
                      <Button type="button" variant="secondary" onClick={() => setPreviewOrder(order)}>
                        View / Print
                      </Button>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : (
        <Panel>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-[13px]">
              <thead className="bg-[#f7f8fb] text-[11px] uppercase tracking-wide text-muted">
                <tr>
                  <Th>Bill #</Th>
                  <Th>Date</Th>
                  <Th>Vendor</Th>
                  <Th>PO #</Th>
                  <Th>Terms</Th>
                  <Th>Amount</Th>
                </tr>
              </thead>
              <tbody>
                {state.orders.length === 0 ? (
                  <tr>
                    <Td colSpan={6} className="py-8 text-center text-muted">
                      No vendor bills yet. Create a Purchase Order to generate a bill.
                    </Td>
                  </tr>
                ) : (
                  state.orders.map((po) => (
                    <tr key={po.id} className="border-t border-line hover:bg-[#f5f9ff]">
                      <Td className="font-mono font-semibold text-ink">BILL-{po.id.replace(/^PO-/, "")}</Td>
                      <Td className="text-xs text-muted">{formatDate(po.createdAt)}</Td>
                      <Td className="font-medium text-ink">{findSupplier(state, po.supplierId)?.name ?? po.supplierId}</Td>
                      <Td>
                        <Link href={`/purchase-orders/${po.id}`} className="text-xs text-info hover:underline">
                          {po.id}
                        </Link>
                      </Td>
                      <Td className="text-xs text-muted">{po.paymentTerms}</Td>
                      <Td className="tabular-nums font-semibold">{formatMoney(orderTotal(po))}</Td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      <Dialog open={Boolean(previewOrder)} title="Tax Invoice Preview" onClose={() => setPreviewOrder(null)}>
        {previewOrder ? (
          <div className="space-y-4 text-xs">
            <div className="flex items-start justify-between border-b border-line pb-3">
              <div>
                <p className="text-base font-bold text-ink">Store1920 ERP</p>
                <p className="text-muted">Al Thakeel · Dubai / Sharjah, UAE</p>
              </div>
              <div className="text-right">
                <p className="font-mono text-sm font-bold text-ink">INV-{previewOrder.id.replace(/^SO-/, "")}</p>
                <p className="text-muted">Date: {formatDate(previewOrder.createdAt)}</p>
              </div>
            </div>
            <div>
              <p className="font-semibold text-ink">Bill To:</p>
              <p>{previewOrder.customerName}</p>
              <p className="text-muted">{previewOrder.customerEmail || previewOrder.customerPhone}</p>
              <p className="text-muted">{previewOrder.shippingAddress}</p>
            </div>
            <div className="rounded-xl border border-line p-3">
              {previewOrder.lines.map((l, idx) => (
                <div key={idx} className="flex justify-between py-1">
                  <span>
                    {l.quantity}× {l.productId}
                  </span>
                  <span className="font-semibold tabular-nums">{formatMoney(l.quantity * l.unitPrice)}</span>
                </div>
              ))}
              <div className="mt-2 flex justify-between border-t border-line pt-2 text-sm font-bold text-ink">
                <span>Total</span>
                <span>{formatMoney(salesOrderTotal(previewOrder))}</span>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" onClick={() => window.print()}>
                Print / Save PDF
              </Button>
            </div>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
