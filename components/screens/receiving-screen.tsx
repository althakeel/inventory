"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ListFrame, SortableHead } from "@/components/list-frame";
import { Badge, Button, Dialog, Field, Td, Th, fieldClass } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { paginate, sortByTime, useListQuery } from "@/lib/list";
import { allows, currentUser, findSupplier, lineOutstanding, nextCode } from "@/lib/model";
import { useStore } from "@/lib/store";
import type { Tone } from "@/lib/types";

interface ReceivingRow {
  key: string;
  at: string;
  number: string;
  party: string;
  orderId: string;
  units: string;
  status: string;
  tone: Tone;
  href: string;
  verifyId?: string;
}

const FILTERS = [
  { id: "Status.All", label: "All shipments" },
  { id: "Status.AwaitingDelivery", label: "Awaiting delivery" },
  { id: "Status.AwaitingVerification", label: "Awaiting verification" },
  { id: "Status.Verified", label: "Verified" },
];

export function ReceivingScreen() {
  const { state, dispatch } = useStore();
  const list = useListQuery();
  const [query, setQuery] = useState("");
  const [verifyId, setVerifyId] = useState<string | null>(null);

  const rows = useMemo(() => {
    if (!state) return [];
    const delivery: ReceivingRow[] = state.orders
      .filter((order) => (order.status === "open" || order.status === "partial") && order.lines.some((line) => lineOutstanding(line) > 0))
      .map((order) => {
        const outstanding = order.lines.reduce((sum, line) => sum + lineOutstanding(line), 0);
        return {
          key: `delivery-${order.id}`,
          at: order.createdAt,
          number: order.id,
          party: findSupplier(state, order.supplierId)?.name ?? "Supplier",
          orderId: order.id,
          units: `${outstanding} outstanding`,
          status: "Awaiting delivery",
          tone: "info" as const,
          href: `/receiving/record/${order.id}`,
        };
      });
    const receipts: ReceivingRow[] = state.receipts.map((receipt) => {
      const order = state.orders.find((item) => item.id === receipt.orderId);
      const units = receipt.lines.reduce((sum, line) => sum + line.delivered, 0);
      const verified = receipt.status === "verified";
      return {
        key: receipt.id,
        at: receipt.recordedAt,
        number: receipt.id,
        party: order ? findSupplier(state, order.supplierId)?.name ?? "Supplier" : "Supplier",
        orderId: receipt.orderId,
        units: `${units} delivered`,
        status: verified ? "Verified" : "Awaiting verification",
        tone: verified ? "good" : "warn",
        href: `/purchase-orders/${receipt.orderId}`,
        verifyId: verified ? undefined : receipt.id,
      };
    });
    const combined = [...delivery, ...receipts];
    const needle = query.trim().toLowerCase();
    return combined.filter((row) => {
      if (list.filter === "Status.AwaitingDelivery" && row.status !== "Awaiting delivery") return false;
      if (list.filter === "Status.AwaitingVerification" && row.status !== "Awaiting verification") return false;
      if (list.filter === "Status.Verified" && row.status !== "Verified") return false;
      if (!needle) return true;
      return (
        row.number.toLowerCase().includes(needle) ||
        row.party.toLowerCase().includes(needle) ||
        row.orderId.toLowerCase().includes(needle)
      );
    });
  }, [state, list.filter, query]);

  if (!state) return null;
  const user = currentUser(state);
  if (!user) return null;
  const sorted = sortByTime(rows, (row) => row.at, list.sortOrder);
  const page = paginate(sorted, list.page, list.perPage);
  const receipt = state.receipts.find((item) => item.id === verifyId);
  const canReceive = allows(user.role, "receive");

  return (
    <div>
      <p className="mb-3 text-xs text-muted">
        Same list layout as a shipments register: status filter, 25 per page, newest created time first. Stock increases only after verification, and only by the accepted quantity.
      </p>
      <ListFrame
        filters={FILTERS}
        filter={FILTERS.some((item) => item.id === list.filter) ? list.filter : "Status.All"}
        onFilter={list.setFilter}
        search={query}
        onSearch={setQuery}
        searchPlaceholder="Search shipment or supplier"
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
        note="Record delivery and verify receipt are separate. Partial deliveries stay open."
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-[13px]">
            <thead className="bg-[#f7f8fb] text-[11px] uppercase tracking-wide text-muted">
              <tr>
                <Th>
                  <SortableHead label="Created time" active order={list.sortOrder} onSort={list.toggleSort} />
                </Th>
                <Th>Number</Th>
                <Th>Supplier</Th>
                <Th>Order</Th>
                <Th>Units</Th>
                <Th>Status</Th>
                <Th> </Th>
              </tr>
            </thead>
            <tbody>
              {page.rows.map((row) => (
                <tr key={row.key} className="border-t border-line hover:bg-[#f5f9ff]">
                  <Td className="text-muted">{formatDate(row.at)}</Td>
                  <Td>
                    <Link href={row.href} className="font-medium text-info">
                      {row.number}
                    </Link>
                  </Td>
                  <Td>{row.party}</Td>
                  <Td>
                    <Link href={`/purchase-orders/${row.orderId}`} className="text-info">
                      {row.orderId}
                    </Link>
                  </Td>
                  <Td>{row.units}</Td>
                  <Td>
                    <Badge tone={row.tone}>{row.status}</Badge>
                  </Td>
                  <Td>
                    {row.verifyId && canReceive ? (
                      <Button type="button" variant="secondary" onClick={() => setVerifyId(row.verifyId ?? null)}>
                        Verify
                      </Button>
                    ) : row.status === "Awaiting delivery" && canReceive ? (
                      <Link href={row.href} className="text-sm font-medium text-info">
                        Record
                      </Link>
                    ) : null}
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ListFrame>
      <Dialog open={Boolean(receipt)} title={receipt ? `Verify ${receipt.id}` : "Verify"} onClose={() => setVerifyId(null)}>
        {receipt ? (
          <div className="space-y-3">
            <p className="text-sm text-muted">Accepted units are added to available stock. Damaged units are not.</p>
            <ul className="space-y-2 text-sm">
              {receipt.lines.map((line) => {
                const product = state.products.find((item) => item.id === line.productId);
                return (
                  <li key={line.productId} className="rounded-md bg-[#f7f8fb] px-3 py-2">
                    <span className="font-medium">{product?.name}</span>
                    <span className="block text-muted">
                      Delivered {line.delivered} · accept {line.accepted} · damaged {line.damaged}
                    </span>
                  </li>
                );
              })}
            </ul>
            {receipt.note ? <p className="text-sm text-muted">{receipt.note}</p> : null}
            <Button
              type="button"
              onClick={() => {
                dispatch({ type: "verifyReceipt", receiptId: receipt.id });
                setVerifyId(null);
                list.setFilter("Status.Verified");
              }}
            >
              Verify receipt
            </Button>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}

export function RecordScreen({ orderId }: { orderId: string }) {
  const { state, dispatch } = useStore();
  const router = useRouter();
  const [note, setNote] = useState("");
  const [documentName, setDocumentName] = useState("");
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<Record<string, { delivered: string; accepted: string; damaged: string }>>({});

  if (!state) return null;
  const user = currentUser(state);
  const order = state.orders.find((item) => item.id === orderId);
  if (!user || !order) return <p className="text-sm text-muted">That order is not open for receiving.</p>;
  if (!allows(user.role, "receive")) return <p className="text-sm text-muted">Warehouse staff record deliveries.</p>;
  const supplier = findSupplier(state, order.supplierId);
  const lines = order.lines.filter((line) => lineOutstanding(line) > 0);
  const purchaseOrderId = order.id;

  function value(productId: string) {
    return draft[productId] ?? { delivered: "", accepted: "", damaged: "" };
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const payload = lines
      .map((line) => {
        const current = value(line.productId);
        const delivered = Number(current.delivered || 0);
        const accepted = Number(current.accepted || 0);
        const damaged = Number(current.damaged || 0);
        return { productId: line.productId, delivered, accepted, damaged, outstanding: lineOutstanding(line) };
      })
      .filter((line) => line.delivered > 0);
    if (!payload.length) {
      setError("Enter a delivered quantity on at least one line.");
      return;
    }
    for (const line of payload) {
      if (!Number.isInteger(line.delivered) || !Number.isInteger(line.accepted) || !Number.isInteger(line.damaged)) {
        setError("Use whole numbers.");
        return;
      }
      if (line.accepted + line.damaged !== line.delivered) {
        setError("Accepted plus damaged must equal delivered.");
        return;
      }
      if (line.delivered > line.outstanding) {
        setError("You cannot receive more than the outstanding quantity.");
        return;
      }
    }
    const id = nextCode(state?.receipts.map((receipt) => receipt.id) ?? [], "GR");
    dispatch({
      type: "recordDelivery",
      id,
      orderId: purchaseOrderId,
      note,
      documentName,
      lines: payload.map(({ productId, delivered, accepted, damaged }) => ({ productId, delivered, accepted, damaged })),
    });
    router.push("/receiving?filter_by=Status.AwaitingVerification&per_page=25&sort_column=created_time&sort_order=D");
  }

  return (
    <form className="mx-auto max-w-3xl space-y-4" onSubmit={submit}>
      <div>
        <p className="text-xs text-muted">Record delivery</p>
        <h1 className="text-xl font-semibold">{order.id}</h1>
        <p className="text-sm text-muted">{supplier?.name}. This does not change stock.</p>
      </div>
      <div className="overflow-hidden rounded-md border border-line bg-white">
        {lines.map((line) => {
          const product = state.products.find((item) => item.id === line.productId);
          const current = value(line.productId);
          return (
            <div key={line.productId} className="grid gap-2 border-t border-line p-3 first:border-t-0 md:grid-cols-[1.3fr_repeat(3,120px)]">
              <div>
                <p className="text-sm font-medium">{product?.name}</p>
                <p className="text-xs text-muted">{lineOutstanding(line)} still outstanding</p>
              </div>
              {(["delivered", "accepted", "damaged"] as const).map((key) => (
                <input
                  key={key}
                  className={fieldClass}
                  inputMode="numeric"
                  placeholder={key[0].toUpperCase() + key.slice(1)}
                  aria-label={key}
                  value={current[key]}
                  onChange={(event) =>
                    setDraft((prev) => ({
                      ...prev,
                      [line.productId]: { ...current, [key]: event.target.value },
                    }))
                  }
                />
              ))}
            </div>
          );
        })}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Delivery note" hint="File name is enough in this demo.">
          <input className={fieldClass} value={documentName} onChange={(event) => setDocumentName(event.target.value)} placeholder="delivery-note.pdf" />
        </Field>
        <Field label="Note">
          <input className={fieldClass} value={note} onChange={(event) => setNote(event.target.value)} />
        </Field>
      </div>
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      <div className="flex gap-2">
        <Button type="submit">Record delivery</Button>
        <Link href="/receiving?filter_by=Status.AwaitingDelivery&per_page=25&sort_column=created_time&sort_order=D" className="inline-flex h-8 items-center px-2 text-sm text-muted">
          Cancel
        </Link>
      </div>
    </form>
  );
}
