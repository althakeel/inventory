"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ListFrame, SortableHead } from "@/components/list-frame";
import { Badge, Button, Dialog, Field, Td, Th, fieldClass } from "@/components/ui";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { paginate, sortByTime, useListQuery } from "@/lib/list";
import {
  ORDER_META,
  allows,
  currentUser,
  findSupplier,
  nextCode,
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
      return order.id.toLowerCase().includes(needle) || supplier?.name.toLowerCase().includes(needle);
    });
  }, [state, list.filter, query]);

  if (!state) return null;
  const user = currentUser(state);
  if (!user) return null;
  const sorted = sortByTime(filtered, (order) => order.createdAt, list.sortOrder);
  const page = paginate(sorted, list.page, list.perPage);

  return (
    <div>
      <p className="mb-3 text-xs text-muted">Purchase orders stay open until the accepted and damaged quantities cover every line.</p>
      <ListFrame
        filters={FILTERS}
        filter={FILTERS.some((item) => item.id === list.filter) ? list.filter : "Status.All"}
        onFilter={list.setFilter}
        search={query}
        onSearch={setQuery}
        searchPlaceholder="Search order or supplier"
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
          allows(user.role, "order") ? (
            <Link href="/purchase-orders/new" className="inline-flex h-8 items-center rounded-md bg-accent px-3 text-[13px] font-medium text-white hover:bg-[#1b6de0]">
              New order
            </Link>
          ) : null
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-[13px]">
            <thead className="bg-[#f7f8fb] text-[11px] uppercase tracking-wide text-muted">
              <tr>
                <Th>
                  <SortableHead label="Created" active order={list.sortOrder} onSort={list.toggleSort} />
                </Th>
                <Th>Order</Th>
                <Th>Supplier</Th>
                <Th>Expected</Th>
                <Th>Outstanding</Th>
                <Th>Total</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {page.rows.map((order) => {
                const supplier = findSupplier(state, order.supplierId);
                const meta = ORDER_META[order.status];
                return (
                  <tr key={order.id} className="border-t border-line hover:bg-[#f5f9ff]">
                    <Td className="text-muted">{formatDate(order.createdAt)}</Td>
                    <Td>
                      <Link href={`/purchase-orders/${order.id}`} className="font-medium text-info">
                        {order.id}
                      </Link>
                    </Td>
                    <Td>{supplier?.name}</Td>
                    <Td>{formatDate(order.expectedDelivery)}</Td>
                    <Td className="tabular-nums">{formatNumber(orderOutstanding(order))}</Td>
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
  const { state, dispatch } = useStore();
  if (!state) return null;
  const user = currentUser(state);
  const order = state.orders.find((item) => item.id === id);
  if (!user || !order) {
    return <p className="text-sm text-muted">That purchase order is not in this warehouse.</p>;
  }
  const supplier = findSupplier(state, order.supplierId);
  const meta = ORDER_META[order.status];
  const receipts = state.receipts.filter((receipt) => receipt.orderId === order.id);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs text-muted">Purchase order</p>
          <h1 className="text-xl font-semibold">{order.id}</h1>
          <p className="text-sm text-muted">
            {supplier?.name} · created {formatDate(order.createdAt)} by {order.createdBy}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={meta.tone}>{meta.label}</Badge>
          <Link href="/purchase-orders" className="text-sm font-medium text-info">
            All orders
          </Link>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-md border border-line bg-white p-3">
          <p className="text-[11px] uppercase tracking-wide text-muted">Expected</p>
          <p className="mt-1 font-medium">{formatDate(order.expectedDelivery)}</p>
        </div>
        <div className="rounded-md border border-line bg-white p-3">
          <p className="text-[11px] uppercase tracking-wide text-muted">Outstanding</p>
          <p className="mt-1 font-medium tabular-nums">{formatNumber(orderOutstanding(order))}</p>
        </div>
        <div className="rounded-md border border-line bg-white p-3">
          <p className="text-[11px] uppercase tracking-wide text-muted">Total</p>
          <p className="mt-1 font-medium tabular-nums">{formatMoney(orderTotal(order))}</p>
        </div>
      </div>
      {order.notes ? <p className="text-sm text-muted">{order.notes}</p> : null}
      <div className="overflow-hidden rounded-md border border-line bg-white">
        <table className="w-full min-w-[720px] text-left text-[13px]">
          <thead className="bg-[#f7f8fb] text-[11px] uppercase tracking-wide text-muted">
            <tr>
              <Th>Product</Th>
              <Th>Ordered</Th>
              <Th>Price</Th>
              <Th>Received</Th>
              <Th>Accepted</Th>
              <Th>Damaged</Th>
              <Th>Outstanding</Th>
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
                  <Td className="tabular-nums">{line.quantity}</Td>
                  <Td className="tabular-nums">{formatMoney(line.unitPrice)}</Td>
                  <Td className="tabular-nums">{line.received}</Td>
                  <Td className="tabular-nums">{line.accepted}</Td>
                  <Td className="tabular-nums">{line.damaged}</Td>
                  <Td className="tabular-nums">{Math.max(0, line.quantity - line.received)}</Td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap gap-2">
        {allows(user.role, "receive") && orderOutstanding(order) > 0 && order.status !== "cancelled" ? (
          <Link href={`/receiving/record/${order.id}`} className="inline-flex h-8 items-center rounded-md bg-accent px-3 text-[13px] font-medium text-white">
            Record delivery
          </Link>
        ) : null}
        {allows(user.role, "order") && order.status === "open" ? (
          <Button type="button" variant="danger" onClick={() => dispatch({ type: "cancelOrder", orderId: order.id })}>
            Cancel order
          </Button>
        ) : null}
      </div>
      <div className="rounded-md border border-line bg-white">
        <h2 className="border-b border-line px-4 py-2 text-sm font-semibold">Receipts</h2>
        {receipts.length === 0 ? (
          <p className="px-4 py-4 text-sm text-muted">No deliveries recorded yet.</p>
        ) : (
          <ul>
            {receipts.map((receipt) => (
              <li key={receipt.id} className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 first:border-t-0">
                <span>
                  <span className="block text-sm font-medium">{receipt.id}</span>
                  <span className="block text-xs text-muted">
                    {receipt.recordedBy} · {formatDate(receipt.recordedAt)}
                  </span>
                </span>
                <Badge tone={receipt.status === "verified" ? "good" : "warn"}>
                  {receipt.status === "verified" ? "Verified" : "Awaiting verification"}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export function OrderCreateScreen({ requestId }: { requestId?: string }) {
  const { state, dispatch } = useStore();
  const [supplierId, setSupplierId] = useState("");
  const [expected, setExpected] = useState("2026-11-25");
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
    return <p className="text-sm text-muted">Procurement creates purchase orders.</p>;
  }

  const chosenSupplier = supplierId || state.products.find((product) => {
    const request = state.requests.find((item) => item.id === requestId);
    return request && product.id === request.productId;
  })?.supplierId || "";

  const available = state.requests.filter((request) => {
    if (request.status !== "approved" || request.orderId) return false;
    const product = state.products.find((item) => item.id === request.productId);
    return product?.supplierId === chosenSupplier;
  });

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!chosenSupplier) {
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
          quantity: Number(quantities[id] || request.quantity),
          unitPrice: Number(prices[id]),
        };
      })
      .filter((line): line is { productId: string; requestId: string; quantity: number; unitPrice: number } => Boolean(line));
    if (!lines.length) {
      setError("Select at least one approved request.");
      return;
    }
    if (lines.some((line) => !Number.isInteger(line.quantity) || line.quantity < 1 || !(line.unitPrice > 0))) {
      setError("Each line needs a whole quantity and a price.");
      return;
    }
    const id = nextCode(state?.orders.map((order) => order.id) ?? [], "PO");
    dispatch({
      type: "createOrder",
      id,
      supplierId: chosenSupplier,
      expectedDelivery: expected,
      notes,
      lines,
    });
    setCreated(id);
    setError("");
  }

  if (created) {
    return (
      <div className="rounded-md border border-line bg-white p-5">
        <h1 className="text-xl font-semibold">{created} created</h1>
        <Link href={`/purchase-orders/${created}`} className="mt-3 inline-block text-sm font-medium text-info">
          Open the order
        </Link>
      </div>
    );
  }

  return (
    <form className="mx-auto max-w-3xl space-y-4" onSubmit={submit}>
      <div>
        <h1 className="text-xl font-semibold">New purchase order</h1>
        <p className="text-sm text-muted">Only approved requests for the selected supplier can be added.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Supplier">
          <select
            className={fieldClass}
            value={chosenSupplier}
            onChange={(event) => {
              setSupplierId(event.target.value);
              setPicked([]);
            }}
          >
            <option value="">Select</option>
            {state.suppliers.map((supplier) => (
              <option key={supplier.id} value={supplier.id}>
                {supplier.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Expected delivery">
          <input className={fieldClass} type="date" value={expected} onChange={(event) => setExpected(event.target.value)} />
        </Field>
      </div>
      <div className="overflow-hidden rounded-md border border-line bg-white">
        {available.length === 0 ? (
          <p className="p-4 text-sm text-muted">No approved requests are waiting for this supplier.</p>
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
                      <span className="block text-xs text-muted">{request.id} · suggested {request.quantity}</span>
                    </span>
                  </label>
                  <input
                    className={fieldClass}
                    inputMode="numeric"
                    disabled={!checked}
                    value={quantities[request.id] ?? String(request.quantity)}
                    onChange={(event) => setQuantities((current) => ({ ...current, [request.id]: event.target.value }))}
                    aria-label="Quantity"
                  />
                  <input
                    className={fieldClass}
                    inputMode="decimal"
                    disabled={!checked}
                    placeholder="Unit price"
                    value={prices[request.id] ?? ""}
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
      <Button type="submit">Create order</Button>
    </form>
  );
}
