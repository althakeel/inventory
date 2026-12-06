"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge, Button, Dialog, Field, PageHeader, Panel, fieldClass } from "@/components/ui";
import { formatMoney, formatWhen } from "@/lib/format";
import {
  REQUEST_META,
  canDecide,
  currentUser,
  findProduct,
  findQuotation,
  findSupplier,
  latestQuotationFor,
} from "@/lib/model";
import { useStore } from "@/lib/store";

export function ApprovalsScreen() {
  const { state, dispatch, busy } = useStore();
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [qtyDraft, setQtyDraft] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  if (!state) return null;
  const user = currentUser(state);
  if (!user) return null;

  const queue = state.requests
    .filter((request) => canDecide(user.role, request.status))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const stageTitle = (status: string) =>
    status === "pending_procurement"
      ? "Stage 1 · Waiting on Procurement (supplier check)"
      : status === "pending_manager"
        ? "Stage 2 · Waiting on Operation / Manager"
        : "Stage 3 · Waiting on Accounts";
  const groups = ["pending_procurement", "pending_manager", "pending_accounts"]
    .map((status) => ({ title: stageTitle(status), items: queue.filter((request) => request.status === status) }))
    .filter((group) => group.items.length > 0 || user.role === "admin");

  return (
    <div>
      <PageHeader
        eyebrow={user.role === "accounts" ? "Financial review · Accounts" : user.role === "admin" ? "All approval queues" : "Business review · Manager"}
        title="Approvals"
        description="Manager approves business need and quantity first. Accounts reviews supplier quotation, price, currency, payment terms and budget second. Approvals must happen inside the ERP."
      />
      {note ? <p className="mb-4 rounded-xl bg-[#e6f7ee] px-4 py-2.5 text-sm text-good">{note}</p> : null}
      {error && !rejectId ? <p className="mb-4 rounded-xl bg-[#fdecec] px-4 py-2.5 text-sm text-bad">{error}</p> : null}

      <div className="space-y-6">
        {groups.map((group) => (
          <section key={group.title}>
            <h2 className="mb-3 text-sm font-semibold">{group.title}</h2>
            {group.items.length === 0 ? (
              <Panel>
                <p className="p-4 text-sm text-muted">Nothing waiting in this queue.</p>
              </Panel>
            ) : (
              <div className="grid gap-3">
                {group.items.map((request) => {
                  const product = findProduct(state, request.productId);
                  const supplier = findSupplier(state, request.supplierId);
                  const isProcurement = request.status === "pending_procurement";
                  const quote =
                    findQuotation(state, request.quotationId) ??
                    (product ? latestQuotationFor(state, product.id, product.supplierId) : undefined);
                  const meta = REQUEST_META[request.status];
                  const latest = request.comments[request.comments.length - 1];
                  const isManager = request.status === "pending_manager";
                  const qtyValue = qtyDraft[request.id] ?? String(request.quantity);
                  const estTotal = quote ? (Number(qtyValue) || request.quantity) * quote.unitPrice : null;

                  return (
                    <article key={request.id} className="rounded-2xl border border-line bg-card p-5 shadow-[0_6px_20px_-14px_rgba(20,26,51,0.14)]">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <Link href={`/purchase-requests/${request.id}`} className="text-base font-semibold hover:underline">
                            {product?.name ?? request.productId}
                          </Link>
                          <p className="mt-1 text-sm text-muted">
                            {request.id} · {product?.sku} · {request.location} · Available: <strong className="text-ink">{product?.available ?? "—"}</strong>
                          </p>
                          <p className="mt-1 text-xs text-muted">
                            {request.source} · {request.createdBy} · {formatWhen(request.createdAt)}
                          </p>
                        </div>
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                      </div>

                      <div className="mt-3 grid gap-2 rounded-xl bg-[#f7f8fb] p-3 text-xs sm:grid-cols-4">
                        <div>
                          <span className="text-muted">Supplier</span>
                          <p className="mt-0.5 font-medium text-ink">{supplier?.name ?? "—"}</p>
                        </div>
                        <div>
                          <span className="text-muted">Quotation</span>
                          <p className="mt-0.5 font-mono font-medium text-ink">{quote?.reference ?? "Not linked"}</p>
                        </div>
                        <div>
                          <span className="text-muted">Unit price &amp; terms</span>
                          <p className="mt-0.5 font-medium text-ink">
                            {quote ? `${quote.currency} ${quote.unitPrice.toFixed(2)} · ${quote.paymentTerms}` : "—"}
                          </p>
                        </div>
                        <div>
                          <span className="text-muted">Estimated total</span>
                          <p className="mt-0.5 font-semibold text-ink">{estTotal !== null ? formatMoney(estTotal) : "—"}</p>
                        </div>
                      </div>

                      {latest ? (
                        <p className="mt-3 rounded-xl bg-[#eef5ff] px-3 py-2 text-xs text-[#1b4b8a]">
                          {latest.author}: {latest.text}
                        </p>
                      ) : null}

                      <div className="mt-4 flex flex-wrap items-end gap-2">
                        {isManager ? (
                          <label className="w-32">
                            <span className="mb-1 block text-[11px] font-medium text-muted">Approve qty</span>
                            <input
                              className={fieldClass}
                              inputMode="numeric"
                              value={qtyValue}
                              onChange={(event) =>
                                setQtyDraft((prev) => ({ ...prev, [request.id]: event.target.value }))
                              }
                            />
                          </label>
                        ) : null}
                        {isProcurement ? (
                          <Link
                            href={`/purchase-requests/${request.id}`}
                            className="inline-flex h-8 items-center rounded-md bg-[#141a33] px-3 text-xs font-medium text-white hover:bg-[#2a3358]"
                          >
                            Choose supplier &amp; confirm availability
                          </Link>
                        ) : (
                        <Button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            setError("");
                            const result = await dispatch({
                              type: "approve",
                              requestId: request.id,
                              approvedQuantity: isManager ? Number(qtyValue) : undefined,
                              quotationId: quote?.id,
                            });
                            if (!result.ok) {
                              setError(result.error || "Approval failed.");
                              return;
                            }
                            setNote(
                              isManager
                                ? `${request.id} approved by Manager and routed to Accounts.`
                                : `${request.id} approved by Accounts and routed to Procurement.`,
                            );
                          }}
                        >
                          {isManager ? "Approve & send to Accounts" : "Approve for Procurement"}
                        </Button>
                        )}
                        <Button
                          type="button"
                          variant="danger"
                          disabled={busy}
                          onClick={() => {
                            setRejectId(request.id);
                            setReason("");
                            setError("");
                          }}
                        >
                          Reject
                        </Button>
                        <Link href={`/purchase-requests/${request.id}`} className="inline-flex h-8 items-center px-2 text-sm font-medium text-accent">
                          Full details
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        ))}
      </div>

      <Dialog open={Boolean(rejectId)} title="Reject purchase request" onClose={() => setRejectId(null)}>
        <form
          className="space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            if (!rejectId || !reason.trim()) {
              setError("A rejection reason is required.");
              return;
            }
            const result = await dispatch({ type: "reject", requestId: rejectId, reason });
            if (!result.ok) {
              setError(result.error || "Rejection failed.");
              return;
            }
            setNote(`${rejectId} rejected with reason recorded in history.`);
            setRejectId(null);
          }}
        >
          <Field label="Rejection reason">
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
