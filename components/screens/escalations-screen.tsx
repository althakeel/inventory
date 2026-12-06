"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Dropdown } from "@/components/dropdown";
import { Badge, Button, Field, PageHeader, Panel, cx, fieldClass } from "@/components/ui";
import { formatWhen } from "@/lib/format";
import { canActOnEscalation, currentUser, findDesignation } from "@/lib/model";
import { useStore } from "@/lib/store";
import type { EscalationCase } from "@/lib/types";

const PAYMENT_METHODS = [
  { value: "Bank Transfer", label: "Bank Transfer" },
  { value: "Online Transfer", label: "Online Transfer" },
  { value: "Cheque", label: "Cheque" },
  { value: "Card", label: "Card" },
  { value: "Cash", label: "Cash" },
];

export function EscalationsScreen() {
  const { state, dispatch, busy } = useStore();
  const [filter, setFilter] = useState<"mine" | "open" | "resolved">("open");
  const [lowStockSearch, setLowStockSearch] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [productDraft, setProductDraft] = useState<Record<string, string>>({});
  const [supplierDraft, setSupplierDraft] = useState<Record<string, string>>({});
  const [costDraft, setCostDraft] = useState<Record<string, string>>({});
  const [qtyDraft, setQtyDraft] = useState<Record<string, string>>({});
  const [quoteRefDraft, setQuoteRefDraft] = useState<Record<string, string>>({});
  const [quoteAmtDraft, setQuoteAmtDraft] = useState<Record<string, string>>({});
  const [paymentMethodDraft, setPaymentMethodDraft] = useState<Record<string, string>>({});
  const [paymentDraft, setPaymentDraft] = useState<Record<string, string>>({});
  const [receiptDraft, setReceiptDraft] = useState<Record<string, { name: string; dataUrl: string }>>({});
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  const openProductIds = useMemo(
    () => new Set((state?.escalations ?? []).filter((e) => e.status === "open").map((e) => e.productId)),
    [state],
  );

  const lowStockProducts = useMemo(() => {
    if (!state) return [];
    const q = lowStockSearch.trim().toLowerCase();
    return state.products
      .filter((p) => p.available <= p.threshold && !openProductIds.has(p.id))
      .filter((p) => {
        if (!q) return true;
        return p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || p.location.toLowerCase().includes(q);
      })
      .sort((a, b) => a.available - b.available);
  }, [state, lowStockSearch, openProductIds]);

  if (!state) return null;
  const user = currentUser(state);
  if (!user) return null;

  const myDesignation = findDesignation(state, user.designationId);
  const showLowStockPanel =
    user.role === "admin" ||
    user.designationId === "DES-ADMIN" ||
    user.designationId === "DES-CS" ||
    user.designationId === "DES-OPS";

  const mineCount = state.escalations.filter((item) => canActOnEscalation(user, item, state.workflowSteps)).length;
  const openCount = state.escalations.filter((item) => item.status === "open").length;
  const resolvedCount = state.escalations.filter((item) => item.status === "resolved").length;

  const items = state.escalations.filter((item) => {
    if (filter === "mine") return canActOnEscalation(user, item, state.workflowSteps);
    if (filter === "open") return item.status === "open";
    return item.status === "resolved";
  });

  function onReceiptFile(escalationId: string, file: File | null) {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError("Receipt file must be 2 MB or smaller.");
      return;
    }
    setError("");
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      setReceiptDraft((prev) => ({ ...prev, [escalationId]: { name: file.name, dataUrl } }));
    };
    reader.readAsDataURL(file);
  }

  async function startLowStockFlow(productId: string, productName: string) {
    setError("");
    setFeedback("");
    const result = await dispatch({ type: "createEscalation", productId });
    if (!result.ok) {
      setError(result.error || "Could not start low-stock flow.");
      return;
    }
    setFeedback(`Low-stock flow started for ${productName}. Visible to Customer Support & Operation.`);
  }

  async function act(item: EscalationCase, decision: "forward" | "resolve" | "send_back") {
    setError("");
    setFeedback("");
    const rawQty = qtyDraft[item.id] ?? (item.approvedQuantity ? String(item.approvedQuantity) : String(item.requestedQty));
    const parsedQty = Number(rawQty);
    const receipt = receiptDraft[item.id];
    const result = await dispatch({
      type: "escalationAction",
      escalationId: item.id,
      decision,
      note: notes[item.id] ?? "",
      proposedProduct: productDraft[item.id] ?? item.proposedProduct,
      proposedSupplier: supplierDraft[item.id] ?? item.proposedSupplier,
      proposedCost: costDraft[item.id] ?? item.proposedCost,
      approvedQuantity: Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : undefined,
      quotationRef: quoteRefDraft[item.id] ?? item.quotationRef,
      quotationAmount: quoteAmtDraft[item.id] ?? item.quotationAmount,
      paymentMethod: paymentMethodDraft[item.id] ?? item.paymentMethod ?? "Bank Transfer",
      paymentReference: paymentDraft[item.id] ?? item.paymentReference,
      paymentReceiptName: receipt?.name ?? item.paymentReceiptName,
      paymentReceiptDataUrl: receipt?.dataUrl ?? item.paymentReceiptDataUrl,
    });
    if (!result.ok) {
      setError(result.error || "Action failed.");
      return;
    }
    setNotes((prev) => ({ ...prev, [item.id]: "" }));
    setFeedback(
      decision === "resolve"
        ? `${item.id} resolved and closed.`
        : decision === "send_back"
          ? `${item.id} returned to the previous department.`
          : `${item.id} moved to the next workflow stage.`,
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={`Active designation: ${myDesignation?.name ?? user.role}`}
        title="Low-Stock & Procurement Flow"
        description="Low or out-of-stock items appear for Customer Support & Operation, then route through Procurement, Operation, Marketing Manager, and Accounts (with transfer receipt confirmation)."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/sales-orders"
              className="inline-flex h-8 items-center rounded-md border border-line bg-white px-3 text-xs font-medium text-ink hover:bg-[#f5f8fc]"
            >
              Sales Orders
            </Link>
            {user.role === "admin" ? (
              <Link
                href="/admin"
                className="inline-flex h-8 items-center rounded-md bg-[#141a33] px-3 text-xs font-medium text-white hover:bg-[#2a3358]"
              >
                Configure flow &amp; designations
              </Link>
            ) : null}
          </div>
        }
      />

      {feedback ? <p className="rounded-xl bg-[#e6f7ee] px-4 py-2.5 text-sm text-good">{feedback}</p> : null}
      {error ? <p className="rounded-xl bg-[#fdecec] px-4 py-2.5 text-sm text-bad">{error}</p> : null}

      {/* Low Stock Alerts visible to Customer Support & Operation */}
      {showLowStockPanel ? (
        <Panel>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
            <div>
              <h2 className="text-sm font-semibold text-ink">
                Low Stock Alerts — Customer Support &amp; Operation ({lowStockProducts.length})
              </h2>
              <p className="text-xs text-muted">
                Products at or below stock threshold. Start a procurement flow to send to Procurement.
              </p>
            </div>
            <input
              className="h-8 w-60 rounded-lg border border-line bg-white px-3 text-xs text-ink outline-none focus:border-accent"
              placeholder="Search low-stock SKU or product..."
              value={lowStockSearch}
              onChange={(e) => setLowStockSearch(e.target.value)}
            />
          </div>
          {lowStockProducts.length === 0 ? (
            <p className="px-5 py-4 text-xs text-muted">No low-stock items waiting to start a flow.</p>
          ) : (
            <div className="divide-y divide-line">
              {lowStockProducts.slice(0, 8).map((p) => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-2.5 text-xs">
                  <div className="min-w-0 flex-1">
                    <Link href={`/inventory/${p.id}`} className="font-medium text-ink hover:text-accent hover:underline">
                      {p.name}
                    </Link>
                    <p className="mt-0.5 text-muted">
                      <span className="font-mono">{p.sku}</span> · {p.location} · Available:{" "}
                      <strong className={p.available === 0 ? "text-bad" : "text-warn"}>{p.available}</strong> / Threshold {p.threshold}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={busy}
                    onClick={() => void startLowStockFlow(p.id, p.name)}
                  >
                    Start Procurement Flow
                  </Button>
                </div>
              ))}
              {lowStockProducts.length > 8 ? (
                <p className="px-5 py-2 text-[11px] text-muted">
                  Showing first 8 of {lowStockProducts.length} low-stock items. Use search above to filter.
                </p>
              ) : null}
            </div>
          )}
        </Panel>
      ) : null}

      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ["mine", `Action required by me (${mineCount})`],
            ["open", `All open (${openCount})`],
            ["resolved", `Resolved (${resolvedCount})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setFilter(id)}
            className={cx(
              "rounded-full px-3.5 py-1.5 text-xs font-medium transition",
              filter === id ? "bg-[#141a33] text-white" : "bg-white text-muted ring-1 ring-black/5 hover:text-ink",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {items.length === 0 ? (
        <Panel>
          <p className="p-6 text-sm text-muted">
            No escalation cases in this view. Start one from the Low Stock Alerts above or when an out-of-stock order arrives on{" "}
            <Link href="/sales-orders" className="font-medium text-accent hover:underline">
              Sales Orders
            </Link>
            .
          </p>
        </Panel>
      ) : (
        <div className="space-y-5">
          {items.map((item) => {
            const currentStep = state.workflowSteps[item.currentStepIndex];
            const currentDes = findDesignation(state, item.currentDesignationId);
            const canAct = canActOnEscalation(user, item, state.workflowSteps);
            const isLastStep = item.currentStepIndex >= state.workflowSteps.length - 1;
            const uploadedReceipt = receiptDraft[item.id];

            return (
              <article
                key={item.id}
                className="rounded-3xl bg-white p-6 shadow-[0_10px_28px_-16px_rgba(20,26,51,0.18)] ring-1 ring-black/5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-accent">{item.id}</span>
                      <Badge tone={item.status === "resolved" ? "good" : "bad"}>
                        {item.status === "resolved"
                          ? "Resolved"
                          : `Stage ${item.currentStepIndex + 1}/${state.workflowSteps.length} · ${currentDes?.name ?? item.currentDesignationId}`}
                      </Badge>
                      {item.salesOrderId !== "LOW-STOCK" ? (
                        <span className="text-xs text-muted">
                          Order{" "}
                          <Link href={`/sales-orders/${item.salesOrderId}`} className="font-medium text-info hover:underline">
                            {item.salesOrderId} ({item.externalOrderNumber})
                          </Link>
                        </span>
                      ) : (
                        <Badge tone="warn">Low Stock Alert</Badge>
                      )}
                    </div>
                    <h2 className="mt-2 text-lg font-semibold text-ink">
                      {item.productName}{" "}
                      <span className="font-mono text-xs font-normal text-muted">{item.sku}</span>
                    </h2>
                    <p className="mt-0.5 text-sm text-muted">
                      Source: <strong className="text-ink">{item.customerName}</strong> · Requested{" "}
                      <strong className="text-ink">{item.requestedQty}</strong> · Available:{" "}
                      <strong className="text-bad">{item.availableAtOrder}</strong>
                    </p>
                  </div>
                  <p className="text-xs text-muted">Updated {formatWhen(item.updatedAt)}</p>
                </div>

                {/* Visual pipeline */}
                <div className="mt-5 overflow-x-auto pb-2">
                  <ol className="flex min-w-max items-center gap-1.5">
                    {state.workflowSteps.map((step, idx) => {
                      const des = findDesignation(state, step.designationId);
                      const done = item.status === "resolved" || idx < item.currentStepIndex;
                      const active = item.status === "open" && idx === item.currentStepIndex;
                      return (
                        <li key={step.id} className="flex items-center gap-1.5">
                          <div
                            className={cx(
                              "rounded-xl px-2.5 py-1.5 text-[11px] leading-tight transition",
                              done
                                ? "bg-[#e6f7ee] text-[#1f6b45]"
                                : active
                                  ? "bg-[#141a33] font-semibold text-white shadow-sm"
                                  : "bg-[#f3f5f9] text-muted",
                            )}
                          >
                            <span className="block font-semibold">
                              {idx + 1}. {des?.name ?? step.designationId}
                            </span>
                            <span className={cx("block text-[10px]", active ? "text-white/75" : "opacity-75")}>
                              {step.title}
                            </span>
                          </div>
                          {idx < state.workflowSteps.length - 1 ? (
                            <span className="text-xs text-[#c5cdd8]" aria-hidden>
                              →
                            </span>
                          ) : null}
                        </li>
                      );
                    })}
                  </ol>
                </div>

                {/* Summary of entered details + Transfer Receipt */}
                {item.proposedSupplier || item.approvedQuantity || item.quotationRef || item.paymentReference ? (
                  <div className="mt-4 grid gap-3 rounded-2xl bg-[#f7f8fb] p-3.5 text-xs sm:grid-cols-4">
                    {item.proposedSupplier || item.proposedProduct ? (
                      <div>
                        <span className="text-muted">Supplier Availability</span>
                        <p className="mt-0.5 font-semibold text-ink">{item.proposedSupplier || "—"}</p>
                        {item.proposedProduct ? <p className="text-[11px] text-muted">{item.proposedProduct}</p> : null}
                      </div>
                    ) : null}
                    {item.approvedQuantity ? (
                      <div>
                        <span className="text-muted">Approved Quantity</span>
                        <p className="mt-0.5 font-semibold text-ink">{item.approvedQuantity} units</p>
                      </div>
                    ) : null}
                    {item.quotationRef || item.quotationAmount ? (
                      <div>
                        <span className="text-muted">Supplier Quotation</span>
                        <p className="mt-0.5 font-semibold text-ink">{item.quotationRef || "Quotation"}</p>
                        {item.quotationAmount ? <p className="text-[11px] text-muted">{item.quotationAmount}</p> : null}
                      </div>
                    ) : null}
                    {item.paymentReference ? (
                      <div>
                        <span className="text-muted">Payment ({item.paymentMethod || "Bank Transfer"})</span>
                        <p className="mt-0.5 font-mono font-semibold text-good">{item.paymentReference}</p>
                        {item.paymentReceiptName ? (
                          item.paymentReceiptDataUrl ? (
                            <a
                              href={item.paymentReceiptDataUrl}
                              download={item.paymentReceiptName}
                              className="mt-1 inline-flex items-center gap-1 rounded-md bg-[#e6f7ee] px-2 py-0.5 text-[11px] font-medium text-good hover:underline"
                            >
                              Download receipt: {item.paymentReceiptName}
                            </a>
                          ) : (
                            <p className="mt-0.5 text-[11px] text-muted">Receipt: {item.paymentReceiptName}</p>
                          )
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {/* Action panel for current step owner or Super Admin */}
                {item.status === "open" ? (
                  <div className="mt-4 rounded-2xl border border-line bg-[#fafbfd] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-accent">
                          Current step: {currentStep?.title} ({currentDes?.name})
                        </p>
                        <p className="mt-0.5 text-xs text-muted">{currentStep?.description}</p>
                      </div>
                      {!canAct ? (
                        <span className="rounded-full bg-[#fff4e0] px-3 py-1 text-xs font-medium text-[#8a5a00]">
                          Waiting on {currentDes?.name} — switch user in top bar to act
                        </span>
                      ) : null}
                    </div>

                    {canAct ? (
                      <div className="mt-3 space-y-3">
                        {currentStep?.requiresProductDetails ? (
                          <div className="grid gap-2 sm:grid-cols-3">
                            <Field label="Supplier Name (required)">
                              <input
                                className={fieldClass}
                                value={supplierDraft[item.id] ?? item.proposedSupplier ?? ""}
                                onChange={(e) => setSupplierDraft((p) => ({ ...p, [item.id]: e.target.value }))}
                                placeholder="e.g. supplier name"
                              />
                            </Field>
                            <Field label="Product / Availability Note">
                              <input
                                className={fieldClass}
                                value={productDraft[item.id] ?? item.proposedProduct ?? ""}
                                onChange={(e) => setProductDraft((p) => ({ ...p, [item.id]: e.target.value }))}
                                placeholder="e.g. Available in stock with supplier"
                              />
                            </Field>
                            <Field label="Estimated Unit Cost">
                              <input
                                className={fieldClass}
                                value={costDraft[item.id] ?? item.proposedCost ?? ""}
                                onChange={(e) => setCostDraft((p) => ({ ...p, [item.id]: e.target.value }))}
                                placeholder="e.g. AED 45 / unit"
                              />
                            </Field>
                          </div>
                        ) : null}

                        {currentStep?.requiresQuantity ? (
                          <div className="grid gap-2 sm:grid-cols-2">
                            <Field label="Quantity to order (required)">
                              <input
                                type="number"
                                min={1}
                                className={fieldClass}
                                value={qtyDraft[item.id] ?? (item.approvedQuantity ? String(item.approvedQuantity) : String(item.requestedQty))}
                                onChange={(e) => setQtyDraft((p) => ({ ...p, [item.id]: e.target.value }))}
                                placeholder="e.g. 50"
                              />
                            </Field>
                          </div>
                        ) : null}

                        {currentStep?.requiresQuotation ? (
                          <div className="grid gap-2 sm:grid-cols-2">
                            <Field label="Supplier Quotation Ref (required)">
                              <input
                                className={fieldClass}
                                value={quoteRefDraft[item.id] ?? item.quotationRef ?? ""}
                                onChange={(e) => setQuoteRefDraft((p) => ({ ...p, [item.id]: e.target.value }))}
                                placeholder="e.g. QT-2026-104"
                              />
                            </Field>
                            <Field label="Quoted Total Amount">
                              <input
                                className={fieldClass}
                                value={quoteAmtDraft[item.id] ?? item.quotationAmount ?? ""}
                                onChange={(e) => setQuoteAmtDraft((p) => ({ ...p, [item.id]: e.target.value }))}
                                placeholder="e.g. AED 2,250"
                              />
                            </Field>
                          </div>
                        ) : null}

                        {currentStep?.requiresPaymentRef ? (
                          <div className="grid gap-3 sm:grid-cols-3">
                            <Field label="Payment Method">
                              <Dropdown
                                value={paymentMethodDraft[item.id] ?? item.paymentMethod ?? "Bank Transfer"}
                                options={PAYMENT_METHODS}
                                onChange={(v) => setPaymentMethodDraft((p) => ({ ...p, [item.id]: v }))}
                                ariaLabel="Payment method"
                              />
                            </Field>
                            <Field label="Payment / Transfer Reference (required)">
                              <input
                                className={fieldClass}
                                value={paymentDraft[item.id] ?? item.paymentReference ?? ""}
                                onChange={(e) => setPaymentDraft((p) => ({ ...p, [item.id]: e.target.value }))}
                                placeholder="e.g. TRF-2026-8841"
                              />
                            </Field>
                            <Field label="Upload Transfer Receipt (required)">
                              <input
                                type="file"
                                accept="image/*,.pdf"
                                onChange={(e) => onReceiptFile(item.id, e.target.files?.[0] ?? null)}
                                className="block w-full text-xs text-muted file:mr-2 file:rounded-lg file:border-0 file:bg-[#141a33] file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-white hover:file:bg-[#2a3358]"
                              />
                              {uploadedReceipt?.name || item.paymentReceiptName ? (
                                <p className="mt-1 text-[11px] font-medium text-good">
                                  Attached: {uploadedReceipt?.name ?? item.paymentReceiptName}
                                </p>
                              ) : null}
                            </Field>
                          </div>
                        ) : null}

                        <Field label="Handover / decision note">
                          <input
                            className={fieldClass}
                            value={notes[item.id] ?? ""}
                            onChange={(e) => setNotes((p) => ({ ...p, [item.id]: e.target.value }))}
                            placeholder="Add note for the next department or resolution summary..."
                          />
                        </Field>

                        <div className="flex flex-wrap items-center gap-2">
                          <Button type="button" disabled={busy} onClick={() => void act(item, "forward")}>
                            {isLastStep ? currentStep?.actionLabel || "Complete & Close" : currentStep?.actionLabel || "Approve & Forward"}
                          </Button>
                          {currentStep?.canResolve && !isLastStep ? (
                            <Button
                              type="button"
                              variant="secondary"
                              disabled={busy}
                              onClick={() => void act(item, "resolve")}
                            >
                              Resolve &amp; Close directly
                            </Button>
                          ) : null}
                          {item.currentStepIndex > 0 ? (
                            <Button
                              type="button"
                              variant="danger"
                              disabled={busy}
                              onClick={() => void act(item, "send_back")}
                            >
                              Send back to previous step
                            </Button>
                          ) : null}
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <p className="mt-4 rounded-xl bg-[#e6f7ee] px-3.5 py-2 text-xs text-good">
                    Resolution: {item.resolutionNote || "Resolved and closed."}
                  </p>
                )}

                {/* History trail */}
                <details className="mt-4">
                  <summary className="cursor-pointer text-xs font-medium text-muted hover:text-ink">
                    Audit trail ({item.history.length} events)
                  </summary>
                  <ol className="mt-2 space-y-1.5 border-l-2 border-line pl-3 text-xs">
                    {item.history.map((event) => (
                      <li key={event.id}>
                        <span className="font-medium text-ink">{event.action}</span>{" "}
                        <span className="text-muted">
                          by {event.actor} ({event.designationName}) · {formatWhen(event.at)}
                        </span>
                        {event.note ? <p className="text-muted">{event.note}</p> : null}
                      </li>
                    ))}
                  </ol>
                </details>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
