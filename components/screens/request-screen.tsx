"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Badge,
  Button,
  Dialog,
  Field,
  PageHeader,
  Panel,
  fieldClass,
} from "@/components/ui";
import { formatDate, formatMoney, formatWhen } from "@/lib/format";
import {
  REQUEST_META,
  allows,
  canDecide,
  currentUser,
  findProduct,
  findQuotation,
  findSupplier,
  latestQuotationFor,
} from "@/lib/model";
import { useStore } from "@/lib/store";
import { Dropdown } from "@/components/dropdown";

export function RequestScreen({ id }: { id: string }) {
  const { state, dispatch, busy } = useStore();
  const [comment, setComment] = useState("");
  const [pickedSupplierId, setPickedSupplierId] = useState("");
  const [approvedQty, setApprovedQty] = useState("");
  const [decisionNote, setDecisionNote] = useState("");
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  if (!state) return null;
  const user = currentUser(state);
  const request = state.requests.find((item) => item.id === id);
  if (!user || !request) {
    return <PageHeader title="Request not found" description="That purchase request does not exist." />;
  }
  const product = findProduct(state, request.productId);
  const supplier = product ? findSupplier(state, product.supplierId) : undefined;
  const quotation =
    findQuotation(state, request.quotationId) ??
    (product ? latestQuotationFor(state, product.id, product.supplierId) : undefined);
  const meta = REQUEST_META[request.status];
  const canAct = canDecide(user.role, request.status);
  const canOrder = allows(user.role, "order") && request.status === "approved" && !request.orderId;
  const effectiveQty = Number(approvedQty || request.approvedQuantity || request.quantity);
  const estimatedTotal = quotation ? effectiveQty * quotation.unitPrice : null;

  return (
    <div>
      <PageHeader
        eyebrow={`Purchase request · ${request.location}`}
        title={request.id}
        description={product ? `${product.name} · ${product.sku}` : request.productId}
        actions={
          <>
            <Badge tone={meta.tone}>{meta.label}</Badge>
            <Link href="/purchase-requests" className="text-sm font-medium text-accent">
              All requests
            </Link>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="space-y-4">
          <Panel title="Request & commercial details">
            <dl className="grid gap-4 p-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs uppercase tracking-[0.14em] text-muted">Requested quantity</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums">
                  {request.quantity} {product?.unit}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-[0.14em] text-muted">Available now</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums">
                  {product?.available ?? "—"} {product?.unit}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-[0.14em] text-muted">Source &amp; owner</dt>
                <dd className="mt-1 capitalize">
                  {request.source} · {request.createdBy}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-[0.14em] text-muted">Created</dt>
                <dd className="mt-1">{formatWhen(request.createdAt)}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-[0.14em] text-muted">Supplier</dt>
                <dd className="mt-1">{supplier?.name ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-[0.14em] text-muted">Stock location</dt>
                <dd className="mt-1">{request.location}</dd>
              </div>
            </dl>

            <div className="mx-4 mb-4 rounded-xl border border-line bg-[#f7f8fb] p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
                Supplier quotation (for Accounts &amp; Procurement)
              </p>
              {quotation ? (
                <dl className="mt-2 grid gap-2 text-sm sm:grid-cols-3">
                  <div>
                    <dt className="text-xs text-muted">Reference</dt>
                    <dd className="font-mono text-xs font-medium text-ink">{quotation.reference}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Unit price</dt>
                    <dd className="font-medium tabular-nums">
                      {quotation.currency} {quotation.unitPrice.toFixed(2)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Estimated total</dt>
                    <dd className="font-semibold tabular-nums text-ink">
                      {estimatedTotal !== null ? formatMoney(estimatedTotal) : "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Payment terms</dt>
                    <dd>{quotation.paymentTerms}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Valid until</dt>
                    <dd>{formatDate(quotation.validUntil)}</dd>
                  </div>
                </dl>
              ) : (
                <p className="mt-1 text-xs text-muted">
                  No quotation linked yet. Procurement can add one under Suppliers &amp; Quotes.
                </p>
              )}
            </div>

            {request.rejectionReason ? (
              <div className="mx-4 mb-4 rounded-xl bg-[#fdecec] px-3 py-2 text-sm text-bad">
                Rejection reason: {request.rejectionReason}
              </div>
            ) : null}

            {product ? (
              <div className="border-t border-line px-4 py-3">
                <Link href={`/inventory/${product.id}`} className="text-sm font-medium text-accent">
                  Open product
                </Link>
                {request.orderId ? (
                  <Link href={`/purchase-orders/${request.orderId}`} className="ml-4 text-sm font-medium text-accent">
                    Open {request.orderId}
                  </Link>
                ) : null}
              </div>
            ) : null}
          </Panel>

          <Panel title="Comments">
            <ul>
              {request.comments.length === 0 ? (
                <li className="px-4 py-4 text-sm text-muted">No comments yet.</li>
              ) : (
                request.comments.map((item) => (
                  <li key={item.id} className="border-t border-line px-4 py-3 first:border-t-0">
                    <p className="text-sm">{item.text}</p>
                    <p className="mt-1 text-xs text-muted">
                      {item.author} · {formatWhen(item.at)}
                    </p>
                  </li>
                ))
              )}
            </ul>
            <form
              className="space-y-3 border-t border-line p-4"
              onSubmit={async (event) => {
                event.preventDefault();
                if (!comment.trim()) return;
                const result = await dispatch({ type: "comment", requestId: request.id, text: comment });
                if (result.ok) setComment("");
              }}
            >
              <Field label="Add a comment">
                <textarea className={`${fieldClass} h-20 py-2`} value={comment} onChange={(event) => setComment(event.target.value)} />
              </Field>
              <Button type="submit" variant="secondary" disabled={busy}>
                Add comment
              </Button>
            </form>
          </Panel>
        </div>

        <div className="space-y-4">
          {canAct ? (
            <Panel
              title={
                request.status === "pending_procurement"
                  ? "Stage 1 · Procurement supplier availability check"
                  : request.status === "pending_manager"
                    ? "Stage 2 · Operation / Manager review"
                    : "Stage 3 · Accounts review"
              }
            >
              <div className="space-y-3 p-4">
                <p className="text-sm text-muted">
                  {request.status === "pending_procurement"
                    ? "Check with suppliers whether this product is available. If available, enter which supplier & details to send to Operation. If not available, mark it Not Available."
                    : request.status === "pending_manager"
                      ? "Review Procurement's supplier response and confirm the reorder quantity. Approving routes this request to Accounts."
                      : "Confirm supplier quotation, unit price, currency, payment terms and budget. Approving authorizes Procurement to issue a PO."}
                </p>
                {request.supplierResponse && request.status !== "pending_procurement" ? (
                  <div className="rounded-lg border border-line bg-[#f7f8fb] px-3 py-2 text-xs">
                    <span className="font-semibold text-ink">Procurement supplier response: </span>
                    <span className="text-muted">{request.supplierResponse}</span>
                  </div>
                ) : null}
                {request.status === "pending_manager" ? (
                  <Field label="Approved quantity" hint="You may adjust the quantity before routing to Accounts.">
                    <input
                      className={fieldClass}
                      inputMode="numeric"
                      value={approvedQty || String(request.quantity)}
                      onChange={(event) => setApprovedQty(event.target.value)}
                    />
                  </Field>
                ) : null}
                {request.status === "pending_procurement" ? (
                  <Field label="Choose supplier (required)" hint="Suppliers come from Vendors & Quotes.">
                    {state.suppliers.length === 0 ? (
                      <p className="text-xs text-muted">
                        No vendors yet.{" "}
                        <Link href="/suppliers" className="font-medium text-accent hover:underline">
                          Add a supplier first
                        </Link>
                        .
                      </p>
                    ) : (
                      <Dropdown
                        searchable
                        className="w-full"
                        ariaLabel="Supplier"
                        placeholder="Search and choose a supplier..."
                        value={pickedSupplierId}
                        onChange={setPickedSupplierId}
                        options={state.suppliers.map((s) => ({ value: s.id, label: s.name }))}
                      />
                    )}
                  </Field>
                ) : null}
                <Field
                  label={
                    request.status === "pending_procurement"
                      ? "Availability details (required)"
                      : "Decision note (optional)"
                  }
                >
                  <input
                    className={fieldClass}
                    value={decisionNote}
                    onChange={(event) => setDecisionNote(event.target.value)}
                    placeholder={
                      request.status === "pending_procurement"
                        ? "e.g. Available with Al Thakeel Trading, lead time 3 days, AED 45/pc"
                        : request.status === "pending_manager"
                          ? "e.g. Confirmed demand, approved quantity"
                          : "e.g. Quotation verified within budget"
                    }
                  />
                </Field>
                {error ? <p className="text-sm text-bad">{error}</p> : null}
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setError("");
                      const result = await dispatch({
                        type: "approve",
                        requestId: request.id,
                        approvedQuantity:
                          request.status === "pending_manager" ? Number(approvedQty || request.quantity) : undefined,
                        quotationId: quotation?.id,
                        supplierId: request.status === "pending_procurement" ? pickedSupplierId : undefined,
                        note: decisionNote,
                      });
                      if (!result.ok) setError(result.error || "Action failed.");
                      else setDecisionNote("");
                    }}
                  >
                    {request.status === "pending_procurement"
                      ? "Available · Send to Operation"
                      : request.status === "pending_manager"
                        ? "Approve & send to Accounts"
                        : "Approve for Procurement"}
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    disabled={busy}
                    onClick={() => {
                      setReason("");
                      setError("");
                      setRejectOpen(true);
                    }}
                  >
                    {request.status === "pending_procurement" ? "Not Available" : "Reject"}
                  </Button>
                </div>
              </div>
            </Panel>
          ) : request.status === "pending_manager" && user.role === "accounts" ? (
            <Panel title="Approval sequence control">
              <p className="p-4 text-sm text-muted">
                Accounts cannot approve before the Manager. Once the Manager approves this request, it will appear in your Accounts queue.
              </p>
            </Panel>
          ) : null}

          {canOrder ? (
            <Panel title="Stage 4 · Ready for Procurement">
              <div className="p-4">
                <p className="text-sm text-muted">
                  Manager and Accounts approvals are complete. Issue a uniquely numbered purchase order next.
                </p>
                <Link
                  href={`/purchase-orders/new?request=${request.id}`}
                  className="mt-3 inline-flex h-9 items-center rounded-lg bg-[#141a33] px-4 text-sm font-medium text-white hover:bg-[#2a3358]"
                >
                  Issue purchase order
                </Link>
              </div>
            </Panel>
          ) : null}

          <Panel title="Decision history">
            <ol className="space-y-4 p-4">
              {[...request.history].reverse().map((event) => (
                <li key={event.id} className="border-l-2 border-line pl-3">
                  <p className="text-sm font-medium">{event.action}</p>
                  {event.detail ? <p className="text-sm text-muted">{event.detail}</p> : null}
                  <p className="text-xs text-muted">
                    {event.actor} · {formatWhen(event.at)}
                  </p>
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      </div>

      <Dialog open={rejectOpen} title="Reject purchase request" onClose={() => setRejectOpen(false)}>
        <form
          className="space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            if (!reason.trim()) {
              setError("A rejection reason is required.");
              return;
            }
            const result = await dispatch({ type: "reject", requestId: request.id, reason });
            if (!result.ok) {
              setError(result.error || "Rejection failed.");
              return;
            }
            setRejectOpen(false);
          }}
        >
          <Field label="Rejection reason" hint="Rejection stops purchasing and keeps this reason visible in history.">
            <textarea className={`${fieldClass} h-24 py-2`} value={reason} onChange={(event) => setReason(event.target.value)} />
          </Field>
          {error ? <p className="text-sm text-bad">{error}</p> : null}
          <Button type="submit" variant="danger" disabled={busy}>
            Reject request
          </Button>
        </form>
      </Dialog>
    </div>
  );
}
