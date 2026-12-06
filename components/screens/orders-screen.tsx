"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ListFrame, SortableHead } from "@/components/list-frame";
import { Badge, Button, Field, Td, Th, fieldClass } from "@/components/ui";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { paginate, sortByTime, useListQuery } from "@/lib/list";
import {
  ORDER_META,
  allows,
  currentUser,
  findQuotation,
  findSupplier,
  hasReceiptActivity,
  isOrderOverdue,
  latestQuotationFor,
  lineOutstanding,
  orderOutstanding,
  orderTotal,
} from "@/lib/model";
import { useStore } from "@/lib/store";
import type { OrderStatus } from "@/lib/types";

const FILTERS: { id: string; label: string; status?: OrderStatus }[] = [
  { id: "Status.All", label: "All orders" },
  { id: "Status.Open", label: "Open", status: "open" },
  { id: "Status.Partial", label: "Partially received", status: "partial" },
  { id: "Status.Completed", label: "Completed", status: "completed" },
  { id: "Status.Cancelled", label: "Cancelled", status: "cancelled" },
];

export function OrdersScreen() {
  const { state } = useStore();
  const list = useListQuery();
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    if (!state) return [];
    const selected = FILTERS.find((item) => item.id === list.filter);
    const needle = query.trim().toLowerCase();
    return state.orders.filter((order) => {
      if (selected?.status && order.status !== selected.status) return false;
      const supplier = findSupplier(state, order.supplierId);
      if (!needle) return true;
      return (
        order.id.toLowerCase().includes(needle) ||
        supplier?.name.toLowerCase().includes(needle) ||
        (order.quotationRef ?? "").toLowerCase().includes(needle)
      );
    });
  }, [state, list.filter, query]);

  if (!state) return null;
  const user = currentUser(state);
  if (!user) return null;
  const sorted = sortByTime(filtered, (order) => order.createdAt, list.sortOrder);
  const page = paginate(sorted, list.page, list.perPage);

  return (
    <div>
      <p className="mb-3 text-xs text-muted">
        A purchase order records an approved commitment — it never increases sellable stock. Orders stay open until verified accepted units cover the ordered quantity.
      </p>
      <ListFrame
        filters={FILTERS}
        filter={FILTERS.some((item) => item.id === list.filter) ? list.filter : "Status.All"}
        onFilter={list.setFilter}
        search={query}
        onSearch={setQuery}
        searchPlaceholder="Search order, supplier or quote"
        from={page.from}
        to={page.to}
        total={page.total}
        page={page.current}
        pages={page.pages}
        perPage={list.perPage}
        onPage={list.setPage}
        onPerPage={list.setPerPage}
        sortOrder={list.sortOrder}
        onSort={list.toggleSort}
        action={
          <Link
            href="/purchase-orders/new"
            className="inline-flex h-8 items-center rounded-md bg-accent px-3 text-[13px] font-medium text-white hover:bg-[#1b6de0]"
          >
            + New Purchase Order
          </Link>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-[13px]">
            <thead className="bg-[#f7f8fb] text-[11px] uppercase tracking-wide text-muted">
              <tr>
                <Th>
                  <SortableHead label="Created" active order={list.sortOrder} onSort={list.toggleSort} />
                </Th>
                <Th>Order / Quote</Th>
                <Th>Supplier</Th>
                <Th>Expected</Th>
                <Th>Outstanding (Accepted)</Th>
                <Th>Total</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {page.rows.map((order) => {
                const supplier = findSupplier(state, order.supplierId);
                const meta = ORDER_META[order.status];
                const overdue = isOrderOverdue(order);
                return (
                  <tr key={order.id} className="border-t border-line hover:bg-[#f5f9ff]">
                    <Td className="text-muted">{formatDate(order.createdAt)}</Td>
                    <Td>
                      <Link href={`/purchase-orders/${order.id}`} className="font-medium text-info">
                        {order.id}
                      </Link>
                      {order.quotationRef ? (
                        <p className="font-mono text-[11px] text-muted">{order.quotationRef}</p>
                      ) : null}
                    </Td>
                    <Td>
                      <p>{supplier?.name}</p>
                      <p className="text-xs text-muted">{order.paymentTerms}</p>
                    </Td>
                    <Td>
                      <span>{formatDate(order.expectedDelivery)}</span>
                      {overdue ? (
                        <span className="ml-2 rounded-full bg-[#fdecec] px-2 py-0.5 text-[10px] font-medium text-bad">
                          Overdue
                        </span>
                      ) : null}
                    </Td>
                    <Td className="tabular-nums font-medium">{formatNumber(orderOutstanding(order))}</Td>
                    <Td className="tabular-nums">{formatMoney(orderTotal(order))}</Td>
                    <Td>
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </ListFrame>
    </div>
  );
}

export function OrderScreen({ id }: { id: string }) {
  const { state, dispatch, busy } = useStore();
  const [error, setError] = useState("");
  if (!state) return null;
  const user = currentUser(state);
  const order = state.orders.find((item) => item.id === id);
  if (!user || !order) {
    return <p className="text-sm text-muted">That purchase order does not exist.</p>;
  }
  const supplier = findSupplier(state, order.supplierId);
  const meta = ORDER_META[order.status];
  const receipts = state.receipts.filter((receipt) => receipt.orderId === order.id);
  const hasReceipts = hasReceiptActivity(state, order.id);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs text-muted">Purchase order · {order.quotationRef || "No quote ref"}</p>
          <h1 className="text-xl font-semibold">{order.id}</h1>
          <p className="text-sm text-muted">
            {supplier?.name} · {order.paymentTerms} ({order.currency}) · created {formatDate(order.createdAt)} by {order.createdBy}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isOrderOverdue(order) ? <Badge tone="bad">Overdue</Badge> : null}
          <Badge tone={meta.tone}>{meta.label}</Badge>
          <Link href="/purchase-orders" className="text-sm font-medium text-info">
            All orders
          </Link>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-line bg-white p-3.5">
          <p className="text-[11px] uppercase tracking-wide text-muted">Expected delivery</p>
          <p className="mt-1 font-medium">{formatDate(order.expectedDelivery)}</p>
        </div>
        <div className="rounded-xl border border-line bg-white p-3.5">
          <p className="text-[11px] uppercase tracking-wide text-muted">Outstanding accepted</p>
          <p className="mt-1 font-semibold tabular-nums">{formatNumber(orderOutstanding(order))}</p>
        </div>
        <div className="rounded-xl border border-line bg-white p-3.5">
          <p className="text-[11px] uppercase tracking-wide text-muted">Payment terms</p>
          <p className="mt-1 font-medium">{order.paymentTerms}</p>
        </div>
        <div className="rounded-xl border border-line bg-white p-3.5">
          <p className="text-[11px] uppercase tracking-wide text-muted">Order total</p>
          <p className="mt-1 font-semibold tabular-nums">{formatMoney(orderTotal(order))}</p>
        </div>
      </div>

      {order.notes ? <p className="text-sm text-muted">{order.notes}</p> : null}
      {error ? <p className="rounded-xl bg-[#fdecec] px-4 py-2 text-sm text-bad">{error}</p> : null}

      <div className="overflow-hidden rounded-xl border border-line bg-white">
        <table className="w-full min-w-[760px] text-left text-[13px]">
          <thead className="bg-[#f7f8fb] text-[11px] uppercase tracking-wide text-muted">
            <tr>
              <Th>Product</Th>
              <Th>Ordered</Th>
              <Th>Unit price</Th>
              <Th>Physically delivered</Th>
              <Th>Verified accepted</Th>
              <Th>Rejected / damaged</Th>
              <Th>Still outstanding</Th>
            </tr>
          </thead>
          <tbody>
            {order.lines.map((line) => {
              const product = state.products.find((item) => item.id === line.productId);
              return (
                <tr key={line.productId} className="border-t border-line">
                  <Td>
                    {product ? (
                      <Link href={`/inventory/${product.id}`} className="font-medium text-info">
                        {product.name}
                      </Link>
                    ) : (
                      line.productId
                    )}
                    <p className="font-mono text-xs text-muted">{product?.sku}</p>
                  </Td>
                  <Td className="tabular-nums font-medium">{line.quantity}</Td>
                  <Td className="tabular-nums">{formatMoney(line.unitPrice)}</Td>
                  <Td className="tabular-nums">{line.received}</Td>
                  <Td className="tabular-nums font-medium text-good">{line.accepted}</Td>
                  <Td className="tabular-nums text-bad">{line.damaged}</Td>
                  <Td className="tabular-nums font-semibold">{lineOutstanding(line)}</Td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {allows(user.role, "receive") && orderOutstanding(order) > 0 && order.status !== "cancelled" ? (
          <Link
            href={`/receiving/record/${order.id}`}
            className="inline-flex h-8 items-center rounded-md bg-accent px-3 text-[13px] font-medium text-white hover:bg-[#1b6de0]"
          >
            Record delivery
          </Link>
        ) : null}
        {allows(user.role, "order") && order.status === "open" ? (
          hasReceipts ? (
            <span className="text-xs text-muted">
              Cancellation blocked: receipt activity has begun. Procurement &amp; Accounts must review any correction.
            </span>
          ) : (
            <Button
              type="button"
              variant="danger"
              disabled={busy}
              onClick={async () => {
                setError("");
                const result = await dispatch({ type: "cancelOrder", orderId: order.id });
                if (!result.ok) setError(result.error || "Could not cancel order.");
              }}
            >
              Cancel order
            </Button>
          )
        ) : null}
      </div>

      <div className="rounded-xl border border-line bg-white">
        <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">Goods receipts ({receipts.length})</h2>
        {receipts.length === 0 ? (
          <p className="px-4 py-4 text-sm text-muted">No deliveries recorded yet.</p>
        ) : (
          <ul>
            {receipts.map((receipt) => {
              const totals = receipt.lines.reduce(
                (acc, l) => ({
                  delivered: acc.delivered + l.delivered,
                  accepted: acc.accepted + l.accepted,
                  damaged: acc.damaged + l.damaged,
                }),
                { delivered: 0, accepted: 0, damaged: 0 },
              );
              return (
                <li key={receipt.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 first:border-t-0">
                  <div>
                    <p className="text-sm font-medium">
                      {receipt.id} · DN: <span className="font-mono text-xs">{receipt.deliveryNoteRef}</span>
                    </p>
                    <p className="text-xs text-muted">
                      Delivered {totals.delivered} · Accepted {totals.accepted} · Rejected/damaged {totals.damaged} · Recorded by {receipt.recordedBy} ({formatDate(receipt.receivedDate)})
                      {receipt.verifiedBy ? ` · Verified by ${receipt.verifiedBy}` : ""}
                    </p>
                    {receipt.discrepancyReason ? (
                      <p className="mt-1 text-xs text-bad">Discrepancy: {receipt.discrepancyReason}</p>
                    ) : null}
                  </div>
                  <Badge tone={receipt.status === "verified" ? "good" : "warn"}>
                    {receipt.status === "verified" ? "Verified" : "Awaiting verification"}
                  </Badge>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

export function OrderCreateScreen({ requestId }: { requestId?: string }) {
  const { state, dispatch, busy } = useStore();
  const [supplierId, setSupplierId] = useState("");
  const [expected, setExpected] = useState("2026-12-12");
  const [quotationRef, setQuotationRef] = useState("");
  const [paymentTerms, setPaymentTerms] = useState("");
  const [notes, setNotes] = useState("");
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [picked, setPicked] = useState<string[]>(requestId ? [requestId] : []);
  const [error, setError] = useState("");
  const [created, setCreated] = useState("");

  if (!state) return null;
  const user = currentUser(state);
  if (!user) return null;
  if (!allows(user.role, "order")) {
    return <p className="text-sm text-muted">Only Procurement or Administrator can issue purchase orders.</p>;
  }

  const chosenSupplierId =
    supplierId ||
    state.products.find((product) => {
      const request = state.requests.find((item) => item.id === requestId);
      return request && product.id === request.productId;
    })?.supplierId ||
    "";
  const supplier = state.suppliers.find((s) => s.id === chosenSupplierId);

  const available = state.requests.filter((request) => {
    if (request.status !== "approved" || request.orderId) return false;
    const product = state.products.find((item) => item.id === request.productId);
    return product?.supplierId === chosenSupplierId;
  });

  function defaultPriceFor(requestIdKey: string) {
    const req = state?.requests.find((r) => r.id === requestIdKey);
    if (!req || !state) return "";
    const q = findQuotation(state, req.quotationId) ?? latestQuotationFor(state, req.productId, chosenSupplierId);
    return q ? String(q.unitPrice) : "";
  }

  function defaultQuoteRef() {
    if (quotationRef) return quotationRef;
    const first = state?.requests.find((r) => picked.includes(r.id));
    if (!first || !state) return "";
    const q = findQuotation(state, first.quotationId) ?? latestQuotationFor(state, first.productId, chosenSupplierId);
    return q?.reference ?? "";
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    if (!chosenSupplierId) {
      setError("Choose a supplier.");
      return;
    }
    const lines = picked
      .map((id) => {
        const request = state?.requests.find((item) => item.id === id);
        if (!request) return null;
        return {
          productId: request.productId,
          requestId: request.id,
          quantity: Number(quantities[id] ?? request.approvedQuantity ?? request.quantity),
          unitPrice: Number(prices[id] ?? defaultPriceFor(id)),
        };
      })
      .filter((line): line is { productId: string; requestId: string; quantity: number; unitPrice: number } => Boolean(line));

    if (!lines.length) {
      setError("Select at least one approved request.");
      return;
    }
    if (lines.some((line) => !Number.isInteger(line.quantity) || line.quantity < 1 || !(line.unitPrice > 0))) {
      setError("Each line needs a whole quantity and a unit price.");
      return;
    }
    const result = await dispatch({
      type: "createOrder",
      supplierId: chosenSupplierId,
      expectedDelivery: expected,
      quotationRef: defaultQuoteRef(),
      currency: supplier?.currency || "AED",
      paymentTerms: paymentTerms || supplier?.defaultPaymentTerms || "Net 30",
      notes,
      lines,
    });
    if (!result.ok) {
      setError(result.error || "Could not issue purchase order.");
      return;
    }
    const newOrder = result.data?.order as { id?: string } | undefined;
    setCreated(newOrder?.id ?? "PO");
  }

  if (created) {
    return (
      <div className="rounded-2xl border border-line bg-white p-6">
        <h1 className="text-xl font-semibold">{created} issued</h1>
        <p className="mt-1 text-sm text-muted">
          The purchase order is live. Receiving team has been notified; sellable stock will only update after verified receipt.
        </p>
        <Link href={`/purchase-orders/${created}`} className="mt-4 inline-block text-sm font-medium text-accent hover:underline">
          Open {created}
        </Link>
      </div>
    );
  }

  return (
    <form className="mx-auto max-w-3xl space-y-4" onSubmit={submit}>
      <div>
        <h1 className="text-xl font-semibold">Issue purchase order</h1>
        <p className="text-sm text-muted">
          Only requests approved by both Manager and Accounts can be ordered. Issuing a PO does not increase sellable stock.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Supplier">
          <select
            className={fieldClass}
            value={chosenSupplierId}
            onChange={(event) => {
              setSupplierId(event.target.value);
              setPicked([]);
            }}
          >
            <option value="">Select supplier</option>
            {state.suppliers.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Expected delivery date">
          <input className={fieldClass} type="date" value={expected} onChange={(event) => setExpected(event.target.value)} />
        </Field>
        <Field label="Quotation reference">
          <input
            className={fieldClass}
            value={defaultQuoteRef()}
            onChange={(event) => setQuotationRef(event.target.value)}
            placeholder="QT-2026-..."
          />
        </Field>
        <Field label="Payment terms">
          <input
            className={fieldClass}
            value={paymentTerms || supplier?.defaultPaymentTerms || "Net 30"}
            onChange={(event) => setPaymentTerms(event.target.value)}
          />
        </Field>
      </div>
      <div className="overflow-hidden rounded-xl border border-line bg-white">
        {available.length === 0 ? (
          <p className="p-4 text-sm text-muted">No Manager + Accounts approved requests are waiting for this supplier.</p>
        ) : (
          <ul>
            {available.map((request) => {
              const product = state.products.find((item) => item.id === request.productId);
              const checked = picked.includes(request.id);
              return (
                <li key={request.id} className="grid gap-2 border-t border-line p-3 first:border-t-0 sm:grid-cols-[1.4fr_120px_140px]">
                  <label className="flex items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={checked}
                      onChange={(event) => {
                        setPicked((current) =>
                          event.target.checked ? [...current, request.id] : current.filter((item) => item !== request.id),
                        );
                      }}
                    />
                    <span>
                      <span className="block font-medium">{product?.name}</span>
                      <span className="block text-xs text-muted">
                        {request.id} · approved {request.approvedQuantity ?? request.quantity} {product?.unit}
                      </span>
                    </span>
                  </label>
                  <input
                    className={fieldClass}
                    inputMode="numeric"
                    disabled={!checked}
                    value={quantities[request.id] ?? String(request.approvedQuantity ?? request.quantity)}
                    onChange={(event) => setQuantities((current) => ({ ...current, [request.id]: event.target.value }))}
                    aria-label="Quantity"
                  />
                  <input
                    className={fieldClass}
                    inputMode="decimal"
                    disabled={!checked}
                    placeholder="Unit price"
                    value={prices[request.id] ?? defaultPriceFor(request.id)}
                    onChange={(event) => setPrices((current) => ({ ...current, [request.id]: event.target.value }))}
                    aria-label="Unit price"
                  />
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <Field label="Notes">
        <textarea className={`${fieldClass} h-20 py-2`} value={notes} onChange={(event) => setNotes(event.target.value)} />
      </Field>
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      <Button type="submit" disabled={busy}>
        {busy ? "Issuing…" : "Issue purchase order"}
      </Button>
    </form>
  );
}
