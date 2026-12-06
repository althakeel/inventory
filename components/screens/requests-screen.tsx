"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Dropdown } from "@/components/dropdown";
import { ListFrame, SortableHead } from "@/components/list-frame";
import { Badge, Button, Dialog, Field, ProductLabel, Td, Th, fieldClass } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { paginate, sortByTime, useListQuery } from "@/lib/list";
import { REQUEST_META, activeRequestFor, allows, currentUser, findProduct } from "@/lib/model";
import { useStore } from "@/lib/store";
import type { RequestStatus } from "@/lib/types";

const FILTERS: { id: string; label: string; status?: RequestStatus }[] = [
  { id: "Status.All", label: "All requests" },
  { id: "Status.PendingProcurement", label: "Pending Procurement", status: "pending_procurement" },
  { id: "Status.PendingManager", label: "Pending Operation / Manager", status: "pending_manager" },
  { id: "Status.PendingAccounts", label: "Pending Accounts", status: "pending_accounts" },
  { id: "Status.Approved", label: "Approved", status: "approved" },
  { id: "Status.Rejected", label: "Not Available / Rejected", status: "rejected" },
];

export function RequestsScreen() {
  const { state, dispatch } = useStore();
  const list = useListQuery();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState("20");
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");

  const filtered = useMemo(() => {
    if (!state) return [];
    const selected = FILTERS.find((item) => item.id === list.filter);
    const needle = query.trim().toLowerCase();
    return state.requests.filter((request) => {
      if (selected?.status && request.status !== selected.status) return false;
      if (!needle) return true;
      const product = findProduct(state, request.productId);
      return (
        request.id.toLowerCase().includes(needle) ||
        product?.name.toLowerCase().includes(needle) ||
        product?.sku.toLowerCase().includes(needle)
      );
    });
  }, [state, list.filter, query]);

  if (!state) return null;
  const user = currentUser(state);
  if (!user) return null;
  const sorted = sortByTime(filtered, (request) => request.createdAt, list.sortOrder);
  const page = paginate(sorted, list.page, list.perPage);
  const eligible = state.products.filter((product) => !activeRequestFor(state, product.id));
  const filter = FILTERS.some((item) => item.id === list.filter) ? list.filter : "Status.All";

  return (
    <div>
      <p className="mb-3 text-xs text-muted">Manager approval comes first, then Accounts. Approved requests stay here until an order is created.</p>
      <ListFrame
        filters={FILTERS}
        filter={filter}
        onFilter={list.setFilter}
        search={query}
        onSearch={setQuery}
        searchPlaceholder="Search request or product"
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
        empty="Nothing in this status."
        action={
          allows(user.role, "createRequest") ? (
            <Button
              type="button"
              disabled={eligible.length === 0}
              onClick={() => {
                setProductId(eligible[0]?.id ?? "");
                setOpen(true);
                setError("");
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
                <Th>Request</Th>
                <Th>Product</Th>
                <Th>Qty</Th>
                <Th>Source</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {page.rows.map((request) => {
                const product = findProduct(state, request.productId);
                const meta = REQUEST_META[request.status];
                return (
                  <tr key={request.id} className="border-t border-line hover:bg-[#f5f9ff]">
                    <Td className="text-muted">{formatDate(request.createdAt)}</Td>
                    <Td>
                      <Link href={`/purchase-requests/${request.id}`} className="font-medium text-info">
                        {request.id}
                      </Link>
                      <p className="text-xs text-muted">{request.createdBy}</p>
                    </Td>
                    <Td>{product ? <ProductLabel product={product} /> : request.productId}</Td>
                    <Td className="tabular-nums">{request.quantity}</Td>
                    <Td className="capitalize">{request.source}</Td>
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
      <Dialog open={open} title="New purchase request" onClose={() => setOpen(false)}>
        <form
          className="space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            setError("");
            const qty = Number(quantity);
            if (!productId || !Number.isInteger(qty) || qty < 1) {
              setError("Choose a product and a whole quantity.");
              return;
            }
            const result = await dispatch({ type: "createRequest", productId, quantity: qty, comment });
            if (!result.ok) {
              setError(result.error || "Could not create request.");
              return;
            }
            setOpen(false);
            list.setFilter("Status.PendingProcurement");
          }}
        >
          <Field label="Product (search by SKU or name)">
            <Dropdown
              searchable
              className="w-full"
              ariaLabel="Product"
              placeholder="Search by SKU or product name..."
              value={productId}
              onChange={(val) => {
                setProductId(val);
                const chosen = eligible.find((p) => p.id === val);
                if (chosen) setQuantity(String(chosen.reorderQuantity));
              }}
              options={eligible.map((product) => ({
                value: product.id,
                label: `${product.sku} · ${product.name} (${product.location} · ${product.available} avail)`,
              }))}
            />
          </Field>
          <Field label="Quantity">
            <input className={fieldClass} value={quantity} onChange={(event) => setQuantity(event.target.value)} />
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
