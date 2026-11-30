"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ListFrame, SortableHead } from "@/components/list-frame";
import { Button, Dialog, Field, Td, Th, fieldClass } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { paginate, sortByTime, useListQuery } from "@/lib/list";
import { allows, currentUser } from "@/lib/model";
import { useStore } from "@/lib/store";

const FILTERS = [{ id: "Status.All", label: "All suppliers" }];

export function SuppliersScreen() {
  const { state, dispatch } = useStore();
  const list = useListQuery();
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ name: "", contact: "", email: "", phone: "", address: "", leadDays: "7" });
  const [error, setError] = useState("");

  const filtered = useMemo(() => {
    if (!state) return [];
    const needle = query.trim().toLowerCase();
    return state.suppliers.filter((supplier) => {
      if (!needle) return true;
      return (
        supplier.name.toLowerCase().includes(needle) ||
        supplier.contact.toLowerCase().includes(needle) ||
        supplier.email.toLowerCase().includes(needle)
      );
    });
  }, [state, query]);

  if (!state) return null;
  const user = currentUser(state);
  if (!user) return null;
  const sorted = sortByTime(filtered, (supplier) => supplier.createdAt, list.sortOrder);
  const page = paginate(sorted, list.page, list.perPage);
  const selected = state.suppliers.find((supplier) => supplier.id === (selectedId ?? page.rows[0]?.id));
  const products = selected ? state.products.filter((product) => product.supplierId === selected.id) : [];
  const orders = selected ? state.orders.filter((order) => order.supplierId === selected.id) : [];
  const canEdit = allows(user.role, "supplier");

  function openNew() {
    setEditing(false);
    setForm({ name: "", contact: "", email: "", phone: "", address: "", leadDays: "7" });
    setError("");
    setOpen(true);
  }

  function openEdit() {
    if (!selected) return;
    setEditing(true);
    setForm({
      name: selected.name,
      contact: selected.contact,
      email: selected.email,
      phone: selected.phone,
      address: selected.address,
      leadDays: String(selected.leadDays),
    });
    setError("");
    setOpen(true);
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(280px,0.7fr)]">
      <ListFrame
        filters={FILTERS}
        filter="Status.All"
        onFilter={() => undefined}
        search={query}
        onSearch={setQuery}
        searchPlaceholder="Search suppliers"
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
        action={canEdit ? <Button type="button" onClick={openNew}>New supplier</Button> : null}
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-[13px]">
            <thead className="bg-[#f7f8fb] text-[11px] uppercase tracking-wide text-muted">
              <tr>
                <Th>
                  <SortableHead label="Created" active order={list.sortOrder} onSort={list.toggleSort} />
                </Th>
                <Th>Supplier</Th>
                <Th>Contact</Th>
                <Th>Lead time</Th>
              </tr>
            </thead>
            <tbody>
              {page.rows.map((supplier) => (
                <tr
                  key={supplier.id}
                  className={`cursor-pointer border-t border-line hover:bg-[#f5f9ff] ${selected?.id === supplier.id ? "bg-[#f5f9ff]" : ""}`}
                  onClick={() => setSelectedId(supplier.id)}
                >
                  <Td className="text-muted">{formatDate(supplier.createdAt)}</Td>
                  <Td>
                    <p className="font-medium">{supplier.name}</p>
                    <p className="text-xs text-muted">{supplier.address}</p>
                  </Td>
                  <Td>
                    <p>{supplier.contact}</p>
                    <p className="text-xs text-muted">{supplier.email}</p>
                  </Td>
                  <Td className="tabular-nums">{supplier.leadDays} days</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ListFrame>
      {selected ? (
        <aside className="rounded-md border border-line bg-white p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold">{selected.name}</h2>
              <p className="text-sm text-muted">{selected.contact}</p>
            </div>
            {canEdit ? (
              <Button type="button" variant="secondary" onClick={openEdit}>
                Edit
              </Button>
            ) : null}
          </div>
          <dl className="mt-4 space-y-2 text-sm">
            <div>
              <dt className="text-xs text-muted">Email</dt>
              <dd>{selected.email}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Phone</dt>
              <dd>{selected.phone}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Address</dt>
              <dd>{selected.address}</dd>
            </div>
          </dl>
          <h3 className="mt-5 text-sm font-semibold">Products supplied</h3>
          <ul className="mt-2 space-y-1 text-sm text-muted">
            {products.length === 0 ? <li>No products linked.</li> : products.map((product) => <li key={product.id}>{product.name}</li>)}
          </ul>
          <h3 className="mt-5 text-sm font-semibold">Purchase history</h3>
          <ul className="mt-2 space-y-1 text-sm">
            {orders.length === 0 ? (
              <li className="text-muted">No orders yet.</li>
            ) : (
              orders.map((order) => (
                <li key={order.id}>
                  <Link href={`/purchase-orders/${order.id}`} className="text-info">
                    {order.id}
                  </Link>
                  <span className="text-muted"> · {order.status}</span>
                </li>
              ))
            )}
          </ul>
        </aside>
      ) : null}
      <Dialog open={open} title={editing ? "Edit supplier" : "New supplier"} onClose={() => setOpen(false)}>
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (!form.name.trim() || !form.email.trim()) {
              setError("Name and email are required.");
              return;
            }
            dispatch({
              type: "saveSupplier",
              supplier: {
                id: editing ? selected?.id : undefined,
                name: form.name,
                contact: form.contact,
                email: form.email,
                phone: form.phone,
                address: form.address,
                leadDays: Number(form.leadDays) || 1,
              },
            });
            setOpen(false);
          }}
        >
          {(["name", "contact", "email", "phone", "address"] as const).map((key) => (
            <Field key={key} label={key[0].toUpperCase() + key.slice(1)}>
              <input className={fieldClass} value={form[key]} onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))} />
            </Field>
          ))}
          <Field label="Lead time (days)">
            <input className={fieldClass} value={form.leadDays} onChange={(event) => setForm((current) => ({ ...current, leadDays: event.target.value }))} />
          </Field>
          {error ? <p className="text-sm text-bad">{error}</p> : null}
          <Button type="submit">{editing ? "Save supplier" : "Add supplier"}</Button>
        </form>
      </Dialog>
    </div>
  );
}
