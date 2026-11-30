"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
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
  { id: "Status.Low", label: "Low stock" },
  { id: "Status.Out", label: "Out of stock" },
];

export function InventoryScreen() {
  const { state, dispatch } = useStore();
  const list = useListQuery();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [open, setOpen] = useState(false);
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState("20");
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");

  const filtered = useMemo(() => {
    if (!state) return [];
    const needle = query.trim().toLowerCase();
    return state.products.filter((product) => {
      const level = stockLevel(product);
      if (list.filter === "Status.Low" && level !== "low") return false;
      if (list.filter === "Status.Out" && level !== "out") return false;
      if (category !== "all" && product.category !== category) return false;
      if (!needle) return true;
      return product.name.toLowerCase().includes(needle) || product.sku.toLowerCase().includes(needle);
    });
  }, [state, list.filter, query, category]);

  if (!state) return null;
  const user = currentUser(state);
  if (!user) return null;
  const categories = [...new Set(state.products.map((product) => product.category))].sort();
  const sorted = sortByTime(filtered, (product) => product.createdAt, list.sortOrder);
  const page = paginate(sorted, list.page, list.perPage);
  const eligible = state.products.filter((product) => !activeRequestFor(state, product.id));

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const qty = Number(quantity);
    if (!productId || !Number.isInteger(qty) || qty < 1) {
      setError("Choose a product and a whole quantity.");
      return;
    }
    dispatch({ type: "createRequest", productId, quantity: qty, comment });
    setOpen(false);
    setComment("");
    router.push("/purchase-requests?filter_by=Status.PendingManager&per_page=25&sort_column=created_time&sort_order=D");
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted">Available stock under the threshold of {state.settings.defaultThreshold} is low stock.</p>
        <select className={`${fieldClass} w-40`} value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Category">
          <option value="all">All categories</option>
          {categories.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </div>
      <ListFrame
        filters={FILTERS}
        filter={FILTERS.some((item) => item.id === list.filter) ? list.filter : "Status.All"}
        onFilter={list.setFilter}
        search={query}
        onSearch={setQuery}
        searchPlaceholder="Search name or SKU"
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
          allows(user.role, "createRequest") ? (
            <Button
              type="button"
              disabled={eligible.length === 0}
              onClick={() => {
                setProductId(eligible[0]?.id ?? "");
                setOpen(true);
              }}
            >
              New request
            </Button>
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
                <Th>Product</Th>
                <Th>Available</Th>
                <Th>Threshold</Th>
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
                    <Td className="tabular-nums font-medium">{product.available}</Td>
                    <Td className="tabular-nums text-muted">{product.threshold}</Td>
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
      <Dialog open={open} title="New purchase request" onClose={() => setOpen(false)}>
        <form className="space-y-4" onSubmit={submit}>
          <Field label="Product" hint="Products with an active request are hidden.">
            <select className={fieldClass} value={productId} onChange={(event) => setProductId(event.target.value)}>
              {eligible.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name} · {product.available} available
                </option>
              ))}
            </select>
          </Field>
          <Field label="Quantity">
            <input className={fieldClass} inputMode="numeric" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
          </Field>
          <Field label="Comment">
            <textarea className={`${fieldClass} h-24 py-2`} value={comment} onChange={(event) => setComment(event.target.value)} />
          </Field>
          {error ? <p className="text-sm text-bad">{error}</p> : null}
          <Button type="submit">Create request</Button>
        </form>
      </Dialog>
    </div>
  );
}
