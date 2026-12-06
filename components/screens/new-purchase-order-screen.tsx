"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Dropdown } from "@/components/dropdown";
import { Button, cx, fieldClass } from "@/components/ui";
import { formatMoney } from "@/lib/format";
import { useStore } from "@/lib/store";

const LOCATIONS = [
  {
    value: "Sharjah fulfilment",
    label: "Sharjah fulfilment",
    address: "Sharjah Fulfilment Center, Industrial Area, Sharjah, UAE",
  },
  {
    value: "Dubai staging",
    label: "Dubai staging",
    address: "Office 201, 2nd Floor, Al Saqr Business Tower, DIFC, Dubai, UAE",
  },
];

const PAYMENT_TERMS = [
  { value: "Due on Receipt", label: "Due on Receipt" },
  { value: "Net 15", label: "Net 15" },
  { value: "Net 30", label: "Net 30" },
  { value: "Net 45", label: "Net 45" },
  { value: "Net 60", label: "Net 60" },
];

const ACCOUNTS = [
  { value: "Cost of Goods Sold", label: "Cost of Goods Sold" },
  { value: "Inventory Asset", label: "Inventory Asset" },
  { value: "Purchases", label: "Purchases" },
];

const TAXES = [
  { value: "5", label: "VAT [5%]" },
  { value: "0", label: "Exempt [0%]" },
];

const SHIPMENTS = [
  { value: "Standard Delivery", label: "Standard Delivery" },
  { value: "Express Courier", label: "Express Courier" },
  { value: "Supplier Pickup", label: "Supplier Pickup" },
  { value: "Air Freight", label: "Air Freight" },
];

interface DraftRow {
  id: string;
  productId: string;
  account: string;
  quantity: string;
  rate: string;
  tax: string;
}

export function NewPurchaseOrderScreen() {
  const { state, refresh } = useStore();
  const router = useRouter();

  const today = new Date().toISOString().slice(0, 10);
  const [supplierId, setSupplierId] = useState(state?.suppliers[0]?.id ?? "");
  const [location, setLocation] = useState(LOCATIONS[0].value);
  const [deliveryMode, setDeliveryMode] = useState<"location" | "customer">("location");
  const [customAddress, setCustomAddress] = useState(LOCATIONS[0].address);
  const [poNumber, setPoNumber] = useState(() => `PO-${String((state?.orders.length ?? 0) + 19).padStart(5, "0")}`);
  const [reference, setReference] = useState("");
  const [poDate, setPoDate] = useState(today);
  const [deliveryDate, setDeliveryDate] = useState("");
  const [paymentTerms, setPaymentTerms] = useState("Due on Receipt");
  const [shipment, setShipment] = useState("Standard Delivery");
  const [discountPct, setDiscountPct] = useState("0");
  const [notes, setNotes] = useState("");
  const [rows, setRows] = useState<DraftRow[]>([
    { id: "row-1", productId: "", account: "Cost of Goods Sold", quantity: "1", rate: "0.00", tax: "5" },
  ]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!state) return null;

  const vendorOptions = state.suppliers.map((s) => ({ value: s.id, label: s.name }));
  const productOptions = state.products.slice(0, 300).map((p) => ({
    value: p.id,
    label: `${p.sku} — ${p.name}`,
  }));

  function updateRow(id: string, patch: Partial<DraftRow>) {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  function addRow() {
    setRows((prev) => [
      ...prev,
      {
        id: `row-${Date.now().toString(36)}`,
        productId: "",
        account: "Cost of Goods Sold",
        quantity: "1",
        rate: "0.00",
        tax: "5",
      },
    ]);
  }

  function removeRow(id: string) {
    if (rows.length <= 1) return;
    setRows((prev) => prev.filter((r) => r.id !== id));
  }

  const subTotal = rows.reduce((sum, r) => sum + (Number(r.quantity) || 0) * (Number(r.rate) || 0), 0);
  const discountValue = (subTotal * Math.min(100, Math.max(0, Number(discountPct) || 0))) / 100;
  const taxTotal = rows.reduce((sum, r) => {
    const lineAmt = (Number(r.quantity) || 0) * (Number(r.rate) || 0);
    const rate = Number(r.tax) || 0;
    return sum + (lineAmt * rate) / 100;
  }, 0);
  const grandTotal = Math.max(0, subTotal - discountValue + taxTotal);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    const validLines = rows
      .filter((r) => r.productId && Number(r.quantity) > 0)
      .map((r) => ({
        productId: r.productId,
        quantity: Number(r.quantity),
        unitCost: Number(r.rate) || 0,
        taxRate: Number(r.tax) || 0,
      }));
    if (!supplierId) {
      setError("Please select a Vendor.");
      return;
    }
    if (validLines.length === 0) {
      setError("Add at least one product row with quantity > 0.");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/purchase-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          poNumber,
          supplierId,
          location,
          deliveryAddress: customAddress,
          reference,
          expectedDate: deliveryDate || poDate,
          paymentTerms,
          shipmentPreference: shipment,
          notes,
          lines: validLines,
        }),
      });
      const json = (await res.json()) as { error?: string; order?: { id: string } };
      if (!res.ok) {
        setError(json.error || "Could not create purchase order.");
        return;
      }
      await refresh();
      router.push(json.order?.id ? `/purchase-orders/${json.order.id}` : "/purchase-orders");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create purchase order.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto max-w-5xl rounded-2xl border border-line bg-white shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-line px-6 py-4">
        <h1 className="text-lg font-semibold text-ink">New Purchase Order</h1>
        <Link
          href="/purchase-orders"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-lg text-muted hover:bg-[#f3f5f9] hover:text-ink"
          aria-label="Close"
        >
          ×
        </Link>
      </div>

      {/* Top Vendor & Delivery Fields */}
      <div className="space-y-4 border-b border-line bg-[#fafbfd] px-6 py-5">
        <div className="grid items-center gap-2 sm:grid-cols-[170px_minmax(0,420px)]">
          <label className="text-xs font-medium text-bad">Vendor Name*</label>
          <Dropdown
            value={supplierId}
            options={vendorOptions}
            onChange={setSupplierId}
            placeholder="Select a Vendor"
            searchable
          />
        </div>

        <div className="grid items-center gap-2 sm:grid-cols-[170px_minmax(0,320px)]">
          <label className="text-xs font-medium text-ink">Location</label>
          <Dropdown
            value={location}
            options={LOCATIONS.map((l) => ({ value: l.value, label: l.label }))}
            onChange={(val) => {
              setLocation(val);
              const found = LOCATIONS.find((l) => l.value === val);
              if (found && deliveryMode === "location") setCustomAddress(found.address);
            }}
          />
        </div>

        <div className="grid items-start gap-2 sm:grid-cols-[170px_minmax(0,420px)]">
          <label className="pt-1 text-xs font-medium text-bad">Delivery Address*</label>
          <div className="space-y-2.5">
            <div className="flex items-center gap-5 text-xs text-ink">
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="radio"
                  checked={deliveryMode === "location"}
                  onChange={() => {
                    setDeliveryMode("location");
                    const found = LOCATIONS.find((l) => l.value === location);
                    if (found) setCustomAddress(found.address);
                  }}
                />
                Locations
              </label>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="radio"
                  checked={deliveryMode === "customer"}
                  onChange={() => setDeliveryMode("customer")}
                />
                Customer
              </label>
            </div>
            <textarea
              rows={3}
              value={customAddress}
              onChange={(e) => setCustomAddress(e.target.value)}
              className={cx(fieldClass, "h-auto py-2 text-xs leading-relaxed")}
              placeholder="Enter delivery address..."
            />
          </div>
        </div>
      </div>

      {/* PO Metadata */}
      <div className="space-y-4 border-b border-line px-6 py-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid items-center gap-2 sm:grid-cols-[170px_1fr]">
            <label className="text-xs font-medium text-bad">Purchase Order#*</label>
            <input className={fieldClass} value={poNumber} onChange={(e) => setPoNumber(e.target.value)} />
          </div>
          <div className="grid items-center gap-2 sm:grid-cols-[130px_1fr]">
            <label className="text-xs font-medium text-ink">Reference#</label>
            <input className={fieldClass} value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Optional ref" />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid items-center gap-2 sm:grid-cols-[170px_1fr]">
            <label className="text-xs font-medium text-ink">Date</label>
            <input type="date" className={fieldClass} value={poDate} onChange={(e) => setPoDate(e.target.value)} />
          </div>
          <div className="grid items-center gap-2 sm:grid-cols-[130px_1fr]">
            <label className="text-xs font-medium text-ink">Payment Terms</label>
            <Dropdown value={paymentTerms} options={PAYMENT_TERMS} onChange={setPaymentTerms} />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid items-center gap-2 sm:grid-cols-[170px_1fr]">
            <label className="text-xs font-medium text-ink">Delivery Date</label>
            <input type="date" className={fieldClass} value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} />
          </div>
          <div className="grid items-center gap-2 sm:grid-cols-[130px_1fr]">
            <label className="text-xs font-medium text-ink">Shipment</label>
            <Dropdown value={shipment} options={SHIPMENTS} onChange={setShipment} />
          </div>
        </div>
      </div>

      {/* Item Table */}
      <div className="px-6 py-5">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-ink">Item Table</h2>
          <span className="text-xs text-muted">Warehouse: {location} · Tax Exclusive</span>
        </div>

        <div className="overflow-visible rounded-xl border border-line">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#f7f8fb] text-[11px] uppercase tracking-wide text-muted">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Item Details</th>
                <th className="w-44 px-3 py-2.5 font-semibold">Account</th>
                <th className="w-24 px-3 py-2.5 text-right font-semibold">Quantity</th>
                <th className="w-28 px-3 py-2.5 text-right font-semibold">Rate (AED)</th>
                <th className="w-32 px-3 py-2.5 font-semibold">Tax</th>
                <th className="w-28 px-3 py-2.5 text-right font-semibold">Amount</th>
                <th className="w-10 px-2 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const amount = (Number(row.quantity) || 0) * (Number(row.rate) || 0);
                return (
                  <tr key={row.id} className="border-t border-line">
                    <td className="px-2.5 py-2">
                      <Dropdown
                        value={row.productId}
                        options={productOptions}
                        onChange={(val) => updateRow(row.id, { productId: val })}
                        placeholder="Type or click to select an item"
                        searchable
                        className="w-full"
                      />
                    </td>
                    <td className="px-2.5 py-2">
                      <Dropdown
                        value={row.account}
                        options={ACCOUNTS}
                        onChange={(val) => updateRow(row.id, { account: val })}
                        className="w-full"
                      />
                    </td>
                    <td className="px-2.5 py-2">
                      <input
                        className={`${fieldClass} text-right tabular-nums`}
                        inputMode="numeric"
                        value={row.quantity}
                        onChange={(e) => updateRow(row.id, { quantity: e.target.value })}
                      />
                    </td>
                    <td className="px-2.5 py-2">
                      <input
                        className={`${fieldClass} text-right tabular-nums`}
                        inputMode="decimal"
                        value={row.rate}
                        onChange={(e) => updateRow(row.id, { rate: e.target.value })}
                      />
                    </td>
                    <td className="px-2.5 py-2">
                      <Dropdown
                        value={row.tax}
                        options={TAXES}
                        onChange={(val) => updateRow(row.id, { tax: val })}
                        className="w-full"
                      />
                    </td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums text-ink">
                      {amount.toFixed(2)}
                    </td>
                    <td className="px-2 py-2 text-center">
                      {rows.length > 1 ? (
                        <button
                          type="button"
                          onClick={() => removeRow(row.id)}
                          className="text-sm text-muted hover:text-bad"
                          aria-label="Remove row"
                        >
                          ×
                        </button>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="mt-3">
          <Button type="button" variant="secondary" onClick={addRow}>
            + Add New Row
          </Button>
        </div>

        {/* Bottom Notes + Totals */}
        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px]">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-ink">Notes</label>
            <textarea
              rows={4}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Will be displayed on purchase order"
              className={cx(fieldClass, "h-auto py-2 text-xs")}
            />
          </div>

          <div className="space-y-3 rounded-2xl bg-[#f7f8fb] p-4 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-medium text-ink">Sub Total</span>
              <span className="font-semibold tabular-nums text-ink">{formatMoney(subTotal)}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted">Discount</span>
              <div className="flex items-center gap-1.5">
                <input
                  className={`${fieldClass} h-7 w-16 text-right tabular-nums`}
                  inputMode="decimal"
                  value={discountPct}
                  onChange={(e) => setDiscountPct(e.target.value)}
                />
                <span className="text-muted">%</span>
                <span className="w-20 text-right tabular-nums text-ink">-{formatMoney(discountValue)}</span>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted">VAT / Tax</span>
              <span className="tabular-nums text-ink">{formatMoney(taxTotal)}</span>
            </div>
            <div className="flex items-center justify-between border-t border-line pt-3 text-sm font-semibold text-ink">
              <span>Total</span>
              <span className="tabular-nums">{formatMoney(grandTotal)}</span>
            </div>
          </div>
        </div>

        {error ? <p className="mt-4 rounded-xl bg-[#fdecec] px-4 py-2.5 text-xs text-bad">{error}</p> : null}
      </div>

      {/* Footer Actions */}
      <div className="flex flex-wrap items-center gap-2 border-t border-line bg-[#fafbfd] px-6 py-4">
        <Button type="submit" disabled={busy}>
          {busy ? "Saving PO…" : "Save and Send PO"}
        </Button>
        <Link
          href="/purchase-orders"
          className="inline-flex h-8 items-center rounded-md border border-line bg-white px-3 text-xs font-medium text-ink hover:bg-[#f5f8fc]"
        >
          Cancel
        </Link>
      </div>
    </form>
  );
}
