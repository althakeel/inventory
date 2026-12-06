"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ListFrame, SortableHead } from "@/components/list-frame";
import { Badge, Button, Dialog, Field, Td, Th, fieldClass } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { paginate, sortByTime, useListQuery } from "@/lib/list";
import { allows, canVerifyReceipt, currentUser, findSupplier, lineOutstanding } from "@/lib/model";
import { useStore } from "@/lib/store";
import type { Receipt, Tone } from "@/lib/types";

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
  receipt?: Receipt;
}

const FILTERS = [
  { id: "Status.All", label: "All shipments & receipts" },
  { id: "Status.AwaitingDelivery", label: "Awaiting delivery" },
  { id: "Status.AwaitingVerification", label: "Awaiting verification" },
  { id: "Status.Verified", label: "Verified" },
];

export function ReceivingScreen() {
  const { state, dispatch, busy } = useStore();
  const list = useListQuery();
  const [query, setQuery] = useState("");
  const [verifyId, setVerifyId] = useState<string | null>(null);
  const [verifyError, setVerifyError] = useState("");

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
          units: `${outstanding} accepted still due`,
          status: "Awaiting delivery",
          tone: "info" as const,
          href: `/receiving/record/${order.id}`,
        };
      });
    const receipts: ReceivingRow[] = state.receipts.map((receipt) => {
      const order = state.orders.find((item) => item.id === receipt.orderId);
      const totals = receipt.lines.reduce(
        (acc, l) => ({ d: acc.d + l.delivered, a: acc.a + l.accepted, r: acc.r + l.damaged }),
        { d: 0, a: 0, r: 0 },
      );
      const verified = receipt.status === "verified";
      return {
        key: receipt.id,
        at: receipt.recordedAt,
        number: `${receipt.id} (${receipt.deliveryNoteRef})`,
        party: order ? findSupplier(state, order.supplierId)?.name ?? "Supplier" : "Supplier",
        orderId: receipt.orderId,
        units: `${totals.d} deliv · ${totals.a} acc · ${totals.r} rej`,
        status: verified ? "Verified" : "Awaiting verification",
        tone: verified ? "good" : "warn",
        href: `/purchase-orders/${receipt.orderId}`,
        receipt,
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
        Separation of duties: the person who records a delivery cannot verify their own receipt. Only verified accepted units increase sellable stock; repeat verification is blocked.
      </p>
      <ListFrame
        filters={FILTERS}
        filter={FILTERS.some((item) => item.id === list.filter) ? list.filter : "Status.All"}
        onFilter={list.setFilter}
        search={query}
        onSearch={setQuery}
        searchPlaceholder="Search receipt, delivery note or supplier"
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
        note="Physical delivery is not accepted stock. Partial deliveries keep the remaining accepted balance open."
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-[13px]">
            <thead className="bg-[#f7f8fb] text-[11px] uppercase tracking-wide text-muted">
              <tr>
                <Th>
                  <SortableHead label="Date" active order={list.sortOrder} onSort={list.toggleSort} />
                </Th>
                <Th>Record / Delivery Note</Th>
                <Th>Supplier</Th>
                <Th>PO</Th>
                <Th>Counts</Th>
                <Th>Status</Th>
                <Th>Action</Th>
              </tr>
            </thead>
            <tbody>
              {page.rows.map((row) => {
                const rec = row.receipt;
                const canVerify = rec ? canVerifyReceipt(user, rec) : false;
                const selfRecorded = rec && rec.status === "awaiting_verification" && rec.recordedById === user.id;
                return (
                  <tr key={row.key} className="border-t border-line hover:bg-[#f5f9ff]">
                    <Td className="text-muted">{formatDate(row.at)}</Td>
                    <Td>
                      <Link href={row.href} className="font-medium text-info">
                        {row.number}
                      </Link>
                      {rec?.overdeliveryFlag ? (
                        <span className="ml-2 rounded-full bg-[#fff4e0] px-2 py-0.5 text-[10px] font-medium text-[#b86e00]">
                          Overdelivery
                        </span>
                      ) : null}
                    </Td>
                    <Td>{row.party}</Td>
                    <Td>
                      <Link href={`/purchase-orders/${row.orderId}`} className="text-info">
                        {row.orderId}
                      </Link>
                    </Td>
                    <Td className="tabular-nums">{row.units}</Td>
                    <Td>
                      <Badge tone={row.tone}>{row.status}</Badge>
                    </Td>
                    <Td>
                      {canVerify && rec ? (
                        <Button
                          type="button"
                          variant="primary"
                          onClick={() => {
                            setVerifyError("");
                            setVerifyId(rec.id);
                          }}
                        >
                          Verify
                        </Button>
                      ) : selfRecorded ? (
                        <span className="text-xs text-muted">Needs verifier</span>
                      ) : rec && rec.status === "awaiting_verification" ? (
                        <span className="text-xs text-muted">Verifier only</span>
                      ) : row.status === "Awaiting delivery" && canReceive ? (
                        <Link href={row.href} className="text-sm font-medium text-info hover:underline">
                          Record delivery
                        </Link>
                      ) : null}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </ListFrame>

      <Dialog open={Boolean(receipt)} title={receipt ? `Verify ${receipt.id}` : "Verify"} onClose={() => setVerifyId(null)}>
        {receipt ? (
          <div className="space-y-3">
            <p className="text-sm text-muted">
              Only verified accepted units will be added to sellable stock. Rejected/damaged units are excluded and remain outstanding on {receipt.orderId}.
            </p>
            <div className="rounded-xl bg-[#f7f8fb] px-3 py-2 text-xs text-muted">
              Delivery note: <strong className="font-mono text-ink">{receipt.deliveryNoteRef}</strong> · Recorded by{" "}
              <strong className="text-ink">{receipt.recordedBy}</strong> on {formatDate(receipt.receivedDate)}
            </div>
            <ul className="space-y-2 text-sm">
              {receipt.lines.map((line) => {
                const product = state.products.find((item) => item.id === line.productId);
                return (
                  <li key={line.productId} className="rounded-xl border border-line px-3 py-2">
                    <span className="font-medium text-ink">{product?.name}</span>
                    <span className="block text-xs text-muted">
                      Delivered {line.delivered} · Accepted <strong className="text-good">+{line.accepted}</strong> · Rejected/damaged{" "}
                      <strong className="text-bad">{line.damaged}</strong>
                    </span>
                  </li>
                );
              })}
            </ul>
            {receipt.discrepancyReason ? (
              <p className="rounded-xl bg-[#fff4e0] px-3 py-2 text-xs text-[#8a5a00]">
                Discrepancy reason: {receipt.discrepancyReason}
              </p>
            ) : null}
            {receipt.note ? <p className="text-sm text-muted">{receipt.note}</p> : null}
            {verifyError ? <p className="text-sm text-bad">{verifyError}</p> : null}
            <Button
              type="button"
              disabled={busy}
              onClick={async () => {
                setVerifyError("");
                const result = await dispatch({ type: "verifyReceipt", receiptId: receipt.id });
                if (!result.ok) {
                  setVerifyError(result.error || "Verification failed.");
                  return;
                }
                setVerifyId(null);
                list.setFilter("Status.Verified");
              }}
            >
              {busy ? "Verifying…" : "Confirm & post accepted stock"}
            </Button>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}

export function RecordScreen({ orderId }: { orderId: string }) {
  const { state, dispatch, busy } = useStore();
  const router = useRouter();
  const [deliveryNoteRef, setDeliveryNoteRef] = useState("");
  const [documentName, setDocumentName] = useState("");
  const [receivedDate, setReceivedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [discrepancyReason, setDiscrepancyReason] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<Record<string, { delivered: string; accepted: string; damaged: string }>>({});

  if (!state) return null;
  const user = currentUser(state);
  const order = state.orders.find((item) => item.id === orderId);
  if (!user || !order) return <p className="text-sm text-muted">That order is not open for receiving.</p>;
  if (!allows(user.role, "receive")) return <p className="text-sm text-muted">Only Stock / Receiving staff record deliveries.</p>;
  const supplier = findSupplier(state, order.supplierId);
  const lines = order.lines.filter((line) => lineOutstanding(line) > 0);
  const purchaseOrderId = order.id;

  function value(productId: string) {
    return draft[productId] ?? { delivered: "", accepted: "", damaged: "" };
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    if (!deliveryNoteRef.trim()) {
      setError("Supplier delivery note reference is required.");
      return;
    }
    const payload = lines
      .map((line) => {
        const current = value(line.productId);
        const delivered = Number(current.delivered || 0);
        const accepted = Number(current.accepted || 0);
        const damaged = Number(current.damaged || 0);
        return { productId: line.productId, delivered, accepted, damaged };
      })
      .filter((line) => line.delivered > 0);

    if (!payload.length) {
      setError("Enter a delivered quantity on at least one line.");
      return;
    }
    const result = await dispatch({
      type: "recordDelivery",
      orderId: purchaseOrderId,
      deliveryNoteRef,
      documentName,
      receivedDate,
      discrepancyReason,
      note,
      lines: payload,
    });
    if (!result.ok) {
      setError(result.error || "Could not record delivery.");
      return;
    }
    router.push("/receiving?filter_by=Status.AwaitingVerification&per_page=25&sort_column=created_time&sort_order=D");
  }

  return (
    <form className="mx-auto max-w-3xl space-y-4" onSubmit={submit}>
      <div>
        <p className="text-xs text-muted">Stage 5 · Receive &amp; inspect</p>
        <h1 className="text-xl font-semibold">Record delivery for {order.id}</h1>
        <p className="text-sm text-muted">
          {supplier?.name} · Recording a physical delivery does not increase sellable stock until an Authorized Verifier verifies it.
        </p>
      </div>
      <div className="overflow-hidden rounded-xl border border-line bg-white">
        {lines.map((line) => {
          const product = state.products.find((item) => item.id === line.productId);
          const current = value(line.productId);
          const outstanding = lineOutstanding(line);
          return (
            <div key={line.productId} className="grid gap-2 border-t border-line p-3.5 first:border-t-0 md:grid-cols-[1.3fr_repeat(3,120px)]">
              <div>
                <p className="text-sm font-medium">{product?.name}</p>
                <p className="text-xs text-muted">
                  Ordered {line.quantity} · Verified accepted {line.accepted} · <strong className="text-ink">{outstanding} still outstanding</strong>
                </p>
              </div>
              {(["delivered", "accepted", "damaged"] as const).map((key) => (
                <input
                  key={key}
                  className={fieldClass}
                  inputMode="numeric"
                  placeholder={key === "damaged" ? "Rejected" : key[0].toUpperCase() + key.slice(1)}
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

      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Supplier delivery note #" hint="Required">
          <input className={fieldClass} value={deliveryNoteRef} onChange={(event) => setDeliveryNoteRef(event.target.value)} placeholder="DN-ATLAS-462" />
        </Field>
        <Field label="Received date">
          <input className={fieldClass} type="date" value={receivedDate} onChange={(event) => setReceivedDate(event.target.value)} />
        </Field>
        <Field label="Attachment file name">
          <input className={fieldClass} value={documentName} onChange={(event) => setDocumentName(event.target.value)} placeholder="delivery-note.pdf" />
        </Field>
      </div>

      <Field
        label="Discrepancy reason"
        hint="Required when there are rejected/damaged units, a partial delivery shortage, or an overdelivery."
      >
        <input
          className={fieldClass}
          value={discrepancyReason}
          onChange={(event) => setDiscrepancyReason(event.target.value)}
          placeholder="e.g. 3 units arrived with cracked packaging; 23 units still pending"
        />
      </Field>

      <Field label="Inspection note (optional)">
        <input className={fieldClass} value={note} onChange={(event) => setNote(event.target.value)} />
      </Field>

      {error ? <p className="rounded-xl bg-[#fdecec] px-3 py-2 text-sm text-bad">{error}</p> : null}

      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>
          {busy ? "Recording…" : "Record delivery for verification"}
        </Button>
        <Link href="/receiving?filter_by=Status.AwaitingDelivery&per_page=25&sort_column=created_time&sort_order=D" className="inline-flex h-8 items-center px-2 text-sm text-muted">
          Cancel
        </Link>
      </div>
    </form>
  );
}
