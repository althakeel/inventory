"use client";

import { useState } from "react";
import { Dropdown } from "@/components/dropdown";
import { Button, Field, PageHeader, Panel, fieldClass } from "@/components/ui";
import { formatWhen } from "@/lib/format";
import { useStore } from "@/lib/store";

const WAREHOUSES = [
  { value: "Sharjah fulfilment", label: "Sharjah fulfilment (SHJ_FULFILMENT)" },
  { value: "Dubai staging", label: "Dubai staging (DXB_STAGING)" },
];

export function TransfersScreen() {
  const { state, refresh } = useStore();
  const [mode, setMode] = useState<"transfer" | "adjust">("transfer");
  const [productId, setProductId] = useState("");
  const [destination, setDestination] = useState("Dubai staging");
  const [quantity, setQuantity] = useState("1");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  if (!state) return null;

  const productOptions = state.products.slice(0, 300).map((p) => ({
    value: p.id,
    label: `${p.sku} · ${p.name} (${p.location}: ${p.available} avail)`,
  }));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    setBusy(true);
    try {
      const res = await fetch("/api/transfers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          sourceProductId: productId,
          destinationLocation: mode === "transfer" ? destination : undefined,
          quantity: Number(quantity),
          reason,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error || "Operation failed.");
        return;
      }
      await refresh();
      setMessage(mode === "transfer" ? "Stock transferred between warehouses." : "Stock adjustment recorded.");
      setReason("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Operation failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Zoho Inventory · Multi-Warehouse"
        title="Warehouse Transfers & Adjustments"
        description="Move stock between Sharjah fulfilment and Dubai staging, or post cycle-count stock adjustments."
      />

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setMode("transfer")}
          className={`rounded-full px-4 py-1.5 text-xs font-medium ${
            mode === "transfer" ? "bg-[#141a33] text-white" : "bg-white text-muted ring-1 ring-black/5"
          }`}
        >
          Inter-Warehouse Transfer
        </button>
        <button
          type="button"
          onClick={() => setMode("adjust")}
          className={`rounded-full px-4 py-1.5 text-xs font-medium ${
            mode === "adjust" ? "bg-[#141a33] text-white" : "bg-white text-muted ring-1 ring-black/5"
          }`}
        >
          Stock Adjustment (+/-)
        </button>
      </div>

      {message ? <p className="rounded-xl bg-[#e6f7ee] px-4 py-2.5 text-sm text-good">{message}</p> : null}
      {error ? <p className="rounded-xl bg-[#fdecec] px-4 py-2.5 text-sm text-bad">{error}</p> : null}

      <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
        <Panel title={mode === "transfer" ? "New Warehouse Transfer" : "New Stock Adjustment"}>
          <form onSubmit={submit} className="space-y-4 p-5">
            <Field label="Product (SKU & source warehouse)">
              <Dropdown
                value={productId}
                options={productOptions}
                onChange={setProductId}
                placeholder="Search SKU or product..."
                searchable
                className="w-full"
              />
            </Field>

            {mode === "transfer" ? (
              <Field label="Destination warehouse">
                <Dropdown
                  value={destination}
                  options={WAREHOUSES}
                  onChange={setDestination}
                  className="w-full"
                />
              </Field>
            ) : null}

            <Field
              label={mode === "transfer" ? "Transfer quantity" : "Adjustment quantity (e.g. +5 or -2)"}
            >
              <input
                className={fieldClass}
                inputMode="numeric"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
              />
            </Field>

            <Field label="Reason / reference">
              <input
                className={fieldClass}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={mode === "transfer" ? "e.g. Replenish Dubai staging" : "e.g. Cycle count, damaged unit"}
              />
            </Field>

            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : mode === "transfer" ? "Execute Transfer" : "Post Adjustment"}
            </Button>
          </form>
        </Panel>

        <Panel title="Recent stock movements">
          <div className="divide-y divide-line">
            {state.movements.length === 0 ? (
              <p className="p-5 text-xs text-muted">No transfers or adjustments recorded yet.</p>
            ) : (
              state.movements.slice(0, 12).map((m) => (
                <div key={m.id} className="px-4 py-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-ink">{m.productId}</span>
                    <span className={m.quantity >= 0 ? "font-semibold text-good" : "font-semibold text-bad"}>
                      {m.quantity >= 0 ? `+${m.quantity}` : m.quantity}
                    </span>
                  </div>
                  <p className="mt-0.5 text-muted">{m.note}</p>
                  <p className="mt-0.5 text-[11px] text-muted">
                    {m.actor} · {formatWhen(m.at)}
                  </p>
                </div>
              ))
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}
