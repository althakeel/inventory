"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Dropdown } from "@/components/dropdown";
import { ListFrame, SortableHead } from "@/components/list-frame";
import {
  Badge,
  Button,
  Dialog,
  Field,
  ProductLabel,
  Td,
  Th,
  fieldClass,
} from "@/components/ui";
import { formatDate } from "@/lib/format";
import { paginate, sortByTime, useListQuery } from "@/lib/list";
import { activeRequestFor, allows, currentUser, findSupplier, stockLevel, stockMeta } from "@/lib/model";
import { useStore } from "@/lib/store";

const FILTERS = [
  { id: "Status.All", label: "All products" },
  { id: "Status.Monitored", label: "Monitored only" },
  { id: "Status.Low", label: "Low stock (< threshold)" },
  { id: "Status.Out", label: "Out of stock" },
];

export function InventoryScreen() {
  const { state, dispatch, refresh, busy } = useStore();
  const list = useListQuery();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [open, setOpen] = useState(false);
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState("20");
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");

  // Create product modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newSku, setNewSku] = useState("");
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState("Store1920");
  const [newLocation, setNewLocation] = useState("Sharjah fulfilment");
  const [newAvailable, setNewAvailable] = useState("0");
  const [newThreshold, setNewThreshold] = useState("20");
  const [newReorderQty, setNewReorderQty] = useState("40");
  const [newMonitored, setNewMonitored] = useState(true);
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState("");

  const filtered = useMemo(() => {
    if (!state) return [];
    const needle = query.trim().toLowerCase();
    const compactNeedle = needle.replace(/[\s-_]+/g, "");
    return state.products.filter((product) => {
      const level = stockLevel(product);
      if (list.filter === "Status.Monitored" && !product.monitored) return false;
      if (list.filter === "Status.Low" && level !== "low") return false;
      if (list.filter === "Status.Out" && level !== "out") return false;
      if (category !== "all" && product.category !== category) return false;
      if (!needle) return true;
      const compactSku = product.sku.toLowerCase().replace(/[\s-_]+/g, "");
      return (
        product.sku.toLowerCase().includes(needle) ||
        (compactNeedle.length > 0 && compactSku.includes(compactNeedle)) ||
        product.name.toLowerCase().includes(needle) ||
        product.location.toLowerCase().includes(needle)
      );
    });
  }, [state, list.filter, query, category]);

  if (!state) return null;
  const user = currentUser(state);
  if (!user) return null;
  const categories = [...new Set(state.products.map((product) => product.category))].sort();
  const sorted = sortByTime(filtered, (product) => product.createdAt, list.sortOrder);
  const page = paginate(sorted, list.page, list.perPage);
  const eligible = state.products.filter((product) => !activeRequestFor(state, product.id, product.location));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    const qty = Number(quantity);
    if (!productId || !Number.isInteger(qty) || qty < 1) {
      setError("Choose a product and a whole quantity.");
      return;
    }
    const result = await dispatch({ type: "createRequest", productId, quantity: qty, comment });
    if (!result.ok) {
      setError(result.error || "Could not create purchase request.");
      return;
    }
    setOpen(false);
    setComment("");
    router.push("/purchase-requests?filter_by=Status.PendingManager&per_page=25&sort_column=created_time&sort_order=D");
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted">
          Stock trigger: only <strong className="text-ink">monitored</strong> products auto-create a request when available stock drops below{" "}
          <strong className="text-ink">{state.settings.defaultThreshold}</strong> (at 20: no request; at 19 or fewer: request created for reorder qty).
        </p>
        <Dropdown
          value={category}
          options={[
            { value: "all", label: "All categories" },
            ...categories.map((item) => ({ value: item, label: item })),
          ]}
          onChange={setCategory}
          ariaLabel="Category"
          className="w-48"
        />
      </div>
      <ListFrame
        filters={FILTERS}
        filter={FILTERS.some((item) => item.id === list.filter) ? list.filter : "Status.All"}
        onFilter={list.setFilter}
        search={query}
        onSearch={(value) => {
          setQuery(value);
          if (list.page !== 1) list.setPage(1);
        }}
        searchPlaceholder="Search by SKU, name, or location"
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
        empty="No products match this filter."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              onClick={() => {
                setCreateError("");
                setCreateOpen(true);
              }}
            >
              + New product
            </Button>
            {allows(user.role, "createRequest") ? (
              <Button
                type="button"
                variant="secondary"
                disabled={eligible.length === 0}
                onClick={() => {
                  const first = eligible[0];
                  setProductId(first?.id ?? "");
                  setQuantity(String(first?.reorderQuantity ?? 20));
                  setError("");
                  setOpen(true);
                }}
              >
                New request
              </Button>
            ) : null}
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-[13px]">
            <thead className="bg-[#f7f8fb] text-[11px] uppercase tracking-wide text-muted">
              <tr>
                <Th>
                  <SortableHead label="Created" active order={list.sortOrder} onSort={list.toggleSort} />
                </Th>
                <Th>Product</Th>
                <Th>Location</Th>
                <Th>Available</Th>
                <Th>Threshold / Reorder</Th>
                <Th>Monitoring</Th>
                <Th>Status</Th>
                <Th>Supplier</Th>
              </tr>
            </thead>
            <tbody>
              {page.rows.map((product) => {
                const meta = stockMeta(stockLevel(product));
                const supplier = findSupplier(state, product.supplierId);
                return (
                  <tr key={product.id} className="border-t border-line hover:bg-[#f5f9ff]">
                    <Td className="text-muted">{formatDate(product.createdAt)}</Td>
                    <Td>
                      <Link href={`/inventory/${product.id}`}>
                        <ProductLabel product={product} />
                      </Link>
                    </Td>
                    <Td className="text-muted">{product.location}</Td>
                    <Td className="tabular-nums font-medium">{product.available}</Td>
                    <Td className="tabular-nums text-muted">
                      &lt;{product.threshold} → {product.reorderQuantity} {product.unit}
                    </Td>
                    <Td>
                      <Badge tone={product.monitored ? "info" : "neutral"}>
                        {product.monitored ? "Monitored" : "Excluded"}
                      </Badge>
                    </Td>
                    <Td>
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                    </Td>
                    <Td>{supplier?.name}</Td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </ListFrame>
      <Dialog open={open} title="New manual purchase request" onClose={() => setOpen(false)}>
        <form className="space-y-4" onSubmit={submit}>
          <Field label="Product (search by SKU or name)" hint="Products with an open request at the same stock location are blocked from duplicates.">
            <Dropdown
              searchable
              className="w-full"
              ariaLabel="Product"
              placeholder="Search by SKU or product name..."
              value={productId}
              onChange={(id) => {
                setProductId(id);
                const chosen = state.products.find((p) => p.id === id);
                if (chosen) setQuantity(String(chosen.reorderQuantity));
              }}
              options={eligible.map((product) => ({
                value: product.id,
                label: `${product.sku} · ${product.name} (${product.location} · ${product.available} avail)`,
              }))}
            />
          </Field>
          <Field label="Quantity">
            <input className={fieldClass} inputMode="numeric" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
          </Field>
          <Field label="Comment">
            <textarea className={`${fieldClass} h-24 py-2`} value={comment} onChange={(event) => setComment(event.target.value)} />
          </Field>
          {error ? <p className="text-sm text-bad">{error}</p> : null}
          <Button type="submit" disabled={busy}>
            {busy ? "Creating…" : "Create request"}
          </Button>
        </form>
      </Dialog>

      <Dialog open={createOpen} title="Add new product" onClose={() => setCreateOpen(false)}>
        <form
          className="space-y-3"
          onSubmit={async (event) => {
            event.preventDefault();
            setCreateError("");
            if (!newSku.trim() || !newName.trim()) {
              setCreateError("SKU and product name are required.");
              return;
            }
            setCreateBusy(true);
            try {
              const res = await fetch("/api/products", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  sku: newSku.trim(),
                  name: newName.trim(),
                  category: newCategory.trim() || "Store1920",
                  location: newLocation.trim() || "Sharjah fulfilment",
                  available: Number(newAvailable) || 0,
                  threshold: Number(newThreshold) || 20,
                  reorderQuantity: Number(newReorderQty) || 40,
                  monitored: newMonitored,
                }),
              });
              const json = (await res.json()) as { error?: string };
              if (!res.ok) {
                setCreateError(json.error || "Could not create product.");
                return;
              }
              await refresh();
              setCreateOpen(false);
              setNewSku("");
              setNewName("");
              setNewAvailable("0");
            } catch (err) {
              setCreateError(err instanceof Error ? err.message : "Could not create product.");
            } finally {
              setCreateBusy(false);
            }
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="SKU">
              <input
                className={fieldClass}
                value={newSku}
                onChange={(e) => setNewSku(e.target.value)}
                placeholder="e.g. ST4099-BK"
              />
            </Field>
            <Field label="Category">
              <input
                className={fieldClass}
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="e.g. Fitness Trackers"
              />
            </Field>
          </div>
          <Field label="Product name">
            <input
              className={fieldClass}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Smart Band Fitness Tracker - Black"
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Warehouse location">
              <input
                className={fieldClass}
                value={newLocation}
                onChange={(e) => setNewLocation(e.target.value)}
                placeholder="Sharjah fulfilment"
              />
            </Field>
            <Field label="Initial available stock">
              <input
                className={fieldClass}
                inputMode="numeric"
                value={newAvailable}
                onChange={(e) => setNewAvailable(e.target.value)}
              />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Low-stock trigger (<)">
              <input
                className={fieldClass}
                inputMode="numeric"
                value={newThreshold}
                onChange={(e) => setNewThreshold(e.target.value)}
              />
            </Field>
            <Field label="Predefined reorder qty">
              <input
                className={fieldClass}
                inputMode="numeric"
                value={newReorderQty}
                onChange={(e) => setNewReorderQty(e.target.value)}
              />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-xs text-ink">
            <input type="checkbox" checked={newMonitored} onChange={(e) => setNewMonitored(e.target.checked)} />
            Enable automatic low-stock monitoring
          </label>
          {createError ? <p className="rounded-lg bg-[#fdecec] px-3 py-2 text-xs text-bad">{createError}</p> : null}
          <Button type="submit" disabled={createBusy}>
            {createBusy ? "Creating…" : "Create product"}
          </Button>
        </form>
      </Dialog>
    </div>
  );
}
