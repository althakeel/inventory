"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ListFrame, SortableHead } from "@/components/list-frame";
import { Badge, Button, Dialog, Field, Td, Th, fieldClass } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { paginate, sortByTime, useListQuery } from "@/lib/list";
import { allows, currentUser, findProduct } from "@/lib/model";
import { useStore } from "@/lib/store";

const FILTERS = [{ id: "Status.All", label: "All suppliers" }];

export function SuppliersScreen() {
  const { state, dispatch, busy, refresh } = useStore();
  const list = useListQuery();
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    name: "",
    contact: "",
    email: "",
    phone: "",
    address: "",
    leadDays: "7",
    defaultPaymentTerms: "Net 30",
    currency: "AED",
  });
  const [quoteForm, setQuoteForm] = useState({
    reference: "",
    productId: "",
    unitPrice: "",
    currency: "AED",
    paymentTerms: "Net 30",
    validUntil: "2026-12-31",
  });
  const [error, setError] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [syncNote, setSyncNote] = useState("");

  async function syncFromStore() {
    setSyncing(true);
    setError("");
    setSyncNote("");
    try {
      const res = await fetch("/api/sync/store1920-suppliers", { method: "POST" });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        summary?: { fetched: number; created: number; updated: number };
      };
      if (!res.ok || !json.summary) {
        setError(json.error || "Supplier sync failed.");
        return;
      }
      setSyncNote(`Synced ${json.summary.fetched} suppliers from store1920.com (${json.summary.created} new, ${json.summary.updated} updated).`);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Supplier sync failed.");
    } finally {
      setSyncing(false);
    }
  }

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
  const quotations = selected ? state.quotations.filter((q) => q.supplierId === selected.id) : [];
  const orders = selected ? state.orders.filter((order) => order.supplierId === selected.id) : [];
  const canEdit = allows(user.role, "supplier");

  function openNew() {
    setEditing(false);
    setForm({
      name: "",
      contact: "",
      email: "",
      phone: "",
      address: "",
      leadDays: "7",
      defaultPaymentTerms: "Net 30",
      currency: "AED",
    });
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
      defaultPaymentTerms: selected.defaultPaymentTerms,
      currency: selected.currency,
    });
    setError("");
    setOpen(true);
  }

  function openNewQuote() {
    if (!selected) return;
    setQuoteForm({
      reference: `QT-${selected.id.slice(4)}-2026-${Math.floor(100 + Math.random() * 899)}`,
      productId: products[0]?.id ?? state?.products[0]?.id ?? "",
      unitPrice: "",
      currency: selected.currency || "AED",
      paymentTerms: selected.defaultPaymentTerms || "Net 30",
      validUntil: "2026-12-31",
    });
    setError("");
    setQuoteOpen(true);
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(320px,0.75fr)]">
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
        action={
          canEdit ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="secondary" disabled={syncing} onClick={() => void syncFromStore()}>
                {syncing ? "Syncing…" : "Sync from store1920"}
              </Button>
              <Button type="button" onClick={openNew}>New supplier</Button>
            </div>
          ) : null
        }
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
                <Th>Terms</Th>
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
                  <Td>
                    <span className="text-xs">{supplier.defaultPaymentTerms}</span>
                    <span className="ml-1.5 text-xs text-muted">({supplier.currency})</span>
                  </Td>
                  <Td className="tabular-nums">{supplier.leadDays} days</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ListFrame>

      {syncNote ? <p className="rounded-xl bg-[#e6f7ee] px-4 py-2.5 text-sm text-good">{syncNote}</p> : null}
      {error && !open && !quoteOpen ? <p className="rounded-xl bg-[#fdecec] px-4 py-2.5 text-sm text-bad">{error}</p> : null}

      {selected ? (
        <aside className="rounded-2xl border border-line bg-white p-5">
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
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-xs text-muted">Email</dt>
              <dd className="truncate">{selected.email}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Phone</dt>
              <dd>{selected.phone}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Payment terms</dt>
              <dd>{selected.defaultPaymentTerms}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Currency</dt>
              <dd>{selected.currency}</dd>
            </div>
          </dl>

          <div className="mt-5 flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Quotations ({quotations.length})</h3>
            {canEdit ? (
              <Button type="button" variant="secondary" onClick={openNewQuote}>
                Add quote
              </Button>
            ) : null}
          </div>
          <ul className="mt-2 space-y-2 text-xs">
            {quotations.length === 0 ? (
              <li className="text-muted">No quotations recorded yet.</li>
            ) : (
              quotations.map((q) => {
                const product = findProduct(state, q.productId);
                return (
                  <li key={q.id} className="rounded-xl bg-[#f7f8fb] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-ink">{q.reference}</span>
                      <Badge tone="info">
                        {q.currency} {q.unitPrice.toFixed(2)}
                      </Badge>
                    </div>
                    <p className="mt-1 font-medium text-ink">{product?.name ?? q.productId}</p>
                    <p className="mt-0.5 text-muted">
                      {q.paymentTerms} · Valid until {formatDate(q.validUntil)}
                    </p>
                  </li>
                );
              })
            )}
          </ul>

          <h3 className="mt-5 text-sm font-semibold">Purchase history</h3>
          <ul className="mt-2 space-y-1 text-sm">
            {orders.length === 0 ? (
              <li className="text-muted">No orders yet.</li>
            ) : (
              orders.map((order) => (
                <li key={order.id}>
                  <Link href={`/purchase-orders/${order.id}`} className="font-medium text-info">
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
          onSubmit={async (event) => {
            event.preventDefault();
            setError("");
            const result = await dispatch({
              type: "saveSupplier",
              supplier: {
                id: editing ? selected?.id : undefined,
                name: form.name,
                contact: form.contact,
                email: form.email,
                phone: form.phone,
                address: form.address,
                leadDays: Number(form.leadDays) || 1,
                defaultPaymentTerms: form.defaultPaymentTerms,
                currency: form.currency,
              },
            });
            if (!result.ok) {
              setError(result.error || "Could not save supplier.");
              return;
            }
            setOpen(false);
          }}
        >
          {(["name", "contact", "email", "phone", "address"] as const).map((key) => (
            <Field key={key} label={key[0].toUpperCase() + key.slice(1)}>
              <input className={fieldClass} value={form[key]} onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))} />
            </Field>
          ))}
          <div className="grid grid-cols-3 gap-2">
            <Field label="Lead days">
              <input className={fieldClass} value={form.leadDays} onChange={(event) => setForm((current) => ({ ...current, leadDays: event.target.value }))} />
            </Field>
            <Field label="Currency">
              <input className={fieldClass} value={form.currency} onChange={(event) => setForm((current) => ({ ...current, currency: event.target.value }))} />
            </Field>
            <Field label="Payment terms">
              <input className={fieldClass} value={form.defaultPaymentTerms} onChange={(event) => setForm((current) => ({ ...current, defaultPaymentTerms: event.target.value }))} />
            </Field>
          </div>
          {error ? <p className="text-sm text-bad">{error}</p> : null}
          <Button type="submit" disabled={busy}>
            {editing ? "Save supplier" : "Add supplier"}
          </Button>
        </form>
      </Dialog>

      <Dialog open={quoteOpen} title={`New quotation · ${selected?.name ?? ""}`} onClose={() => setQuoteOpen(false)}>
        <form
          className="grid gap-3"
          onSubmit={async (event) => {
            event.preventDefault();
            if (!selected) return;
            setError("");
            const result = await dispatch({
              type: "saveQuotation",
              quotation: {
                reference: quoteForm.reference,
                supplierId: selected.id,
                productId: quoteForm.productId,
                unitPrice: Number(quoteForm.unitPrice),
                currency: quoteForm.currency,
                paymentTerms: quoteForm.paymentTerms,
                validUntil: quoteForm.validUntil,
              },
            });
            if (!result.ok) {
              setError(result.error || "Could not save quotation.");
              return;
            }
            setQuoteOpen(false);
          }}
        >
          <Field label="Quotation reference">
            <input className={fieldClass} value={quoteForm.reference} onChange={(event) => setQuoteForm((c) => ({ ...c, reference: event.target.value }))} />
          </Field>
          <Field label="Product">
            <select className={fieldClass} value={quoteForm.productId} onChange={(event) => setQuoteForm((c) => ({ ...c, productId: event.target.value }))}>
              {(products.length ? products : state.products).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku})
                </option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Unit price">
              <input className={fieldClass} inputMode="decimal" value={quoteForm.unitPrice} onChange={(event) => setQuoteForm((c) => ({ ...c, unitPrice: event.target.value }))} />
            </Field>
            <Field label="Currency">
              <input className={fieldClass} value={quoteForm.currency} onChange={(event) => setQuoteForm((c) => ({ ...c, currency: event.target.value }))} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Payment terms">
              <input className={fieldClass} value={quoteForm.paymentTerms} onChange={(event) => setQuoteForm((c) => ({ ...c, paymentTerms: event.target.value }))} />
            </Field>
            <Field label="Valid until">
              <input className={fieldClass} type="date" value={quoteForm.validUntil} onChange={(event) => setQuoteForm((c) => ({ ...c, validUntil: event.target.value }))} />
            </Field>
          </div>
          {error ? <p className="text-sm text-bad">{error}</p> : null}
          <Button type="submit" disabled={busy}>
            Save quotation
          </Button>
        </form>
      </Dialog>
    </div>
  );
}
