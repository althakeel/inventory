"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Badge,
  Button,
  Field,
  PageHeader,
  Panel,
  fieldClass,
} from "@/components/ui";
import { formatWhen, signed } from "@/lib/format";
import {
  activeRequestFor,
  allows,
  currentUser,
  findSupplier,
  REQUEST_META,
  stockLevel,
  stockMeta,
  suggestedQty,
} from "@/lib/model";
import { useStore } from "@/lib/store";

export function ProductScreen({ id }: { id: string }) {
  const { state, dispatch } = useStore();
  const [delta, setDelta] = useState("-1");
  const [note, setNote] = useState("");
  const [threshold, setThreshold] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  if (!state) return null;
  const user = currentUser(state);
  const product = state.products.find((item) => item.id === id);
  if (!user || !product) {
    return (
      <PageHeader
        title="Product not found"
        description="That product is not in this warehouse."
        actions={
          <Link href="/inventory" className="text-sm font-medium text-accent">
            Back to inventory
          </Link>
        }
      />
    );
  }

  const supplier = findSupplier(state, product.supplierId);
  const level = stockMeta(stockLevel(product));
  const active = activeRequestFor(state, product.id);
  const history = [...state.requests.filter((request) => request.productId === product.id)].sort(
    (a, b) => b.createdAt.localeCompare(a.createdAt),
  );
  const movements = state.movements.filter((movement) => movement.productId === product.id);
  const nextAvailable = product.available + Number(delta || 0);
  const willRequest =
    Number.isInteger(Number(delta)) &&
    nextAvailable >= 0 &&
    nextAvailable < product.threshold &&
    !active;

  function adjust(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    const change = Number(delta);
    if (!Number.isInteger(change) || change === 0) {
      setError("Enter a whole number other than zero.");
      return;
    }
    if (product && product.available + change < 0) {
      setError("Available stock cannot go below zero.");
      return;
    }
    if (!note.trim()) {
      setError("Add a note for the movement history.");
      return;
    }
    dispatch({ type: "adjustStock", productId: id, delta: change, note });
    setNote("");
    setMessage("Stock updated.");
  }

  function saveThreshold(event: React.FormEvent) {
    event.preventDefault();
    const value = Number(threshold || product?.threshold);
    if (!Number.isInteger(value) || value < 1) {
      setError("Threshold must be a whole number of at least 1.");
      return;
    }
    dispatch({ type: "setThreshold", productId: id, threshold: value });
    setMessage("Threshold saved.");
    setError("");
  }

  return (
    <div>
      <PageHeader
        eyebrow={product.category}
        title={product.name}
        description={`${product.sku} · ${product.location} · Supplied by ${supplier?.name ?? "—"}`}
        actions={
          <>
            <Badge tone={level.tone}>{level.label}</Badge>
            <Link href="/inventory" className="text-sm font-medium text-accent">
              All products
            </Link>
          </>
        }
      />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Available", product.available],
          ["Reserved", product.reserved],
          ["Incoming", product.incoming],
          ["Threshold", product.threshold],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-2xl border border-line bg-card p-4">
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted">{label}</p>
            <p className="mt-2 text-3xl font-semibold tabular-nums">{value}</p>
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <Panel title="Replenishment">
          <div className="space-y-4 p-4">
            {active ? (
              <div className="rounded-xl border border-line bg-[#faf7f1] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium">Active request {active.id}</p>
                  <Badge tone={REQUEST_META[active.status].tone}>{REQUEST_META[active.status].label}</Badge>
                </div>
                <p className="mt-1 text-sm text-muted">
                  {active.quantity} {product.unit} · {active.source} · {active.createdBy}
                </p>
                <Link href={`/purchase-requests/${active.id}`} className="mt-2 inline-block text-sm font-medium text-accent">
                  Open request
                </Link>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-line p-3 text-sm text-muted">
                No active purchase request.
                {history[0]?.status === "rejected"
                  ? " The last request was rejected, so a new one can be created."
                  : null}{" "}
                A suggested reorder is {suggestedQty(product)} {product.unit}.
                {allows(user.role, "createRequest") ? (
                  <div className="mt-3">
                    <Button
                      type="button"
                      onClick={() => {
                        dispatch({
                          type: "createRequest",
                          productId: product.id,
                          quantity: suggestedQty(product),
                          comment: "",
                        });
                        setMessage("Purchase request created.");
                      }}
                    >
                      Create request
                    </Button>
                  </div>
                ) : null}
              </div>
            )}
            {allows(user.role, "setThreshold") ? (
              <form className="flex flex-wrap items-end gap-2" onSubmit={saveThreshold}>
                <div className="min-w-[140px] flex-1">
                  <Field label="Threshold" hint="Low stock starts under this number.">
                    <input
                      className={fieldClass}
                      inputMode="numeric"
                      value={threshold || String(product.threshold)}
                      onChange={(event) => setThreshold(event.target.value)}
                    />
                  </Field>
                </div>
                <Button type="submit" variant="secondary">
                  Save
                </Button>
              </form>
            ) : null}
          </div>
        </Panel>

        {allows(user.role, "adjustStock") ? (
          <Panel title="Adjust available stock">
            <form className="space-y-3 p-4" onSubmit={adjust}>
              <Field label="Change" hint="Use a negative number to remove stock.">
                <input className={fieldClass} inputMode="numeric" value={delta} onChange={(event) => setDelta(event.target.value)} />
              </Field>
              <Field label="Note">
                <input className={fieldClass} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Cycle count, damage, sample" />
              </Field>
              <p className="text-sm text-muted">
                New available: {Number.isFinite(nextAvailable) ? nextAvailable : "—"}
                {willRequest ? " A purchase request will be created because this falls under the threshold." : ""}
              </p>
              {error ? <p className="text-sm text-bad">{error}</p> : null}
              {message ? <p className="text-sm text-good">{message}</p> : null}
              <Button type="submit">Update stock</Button>
            </form>
          </Panel>
        ) : (
          <Panel title="Movement note">
            <p className="p-4 text-sm text-muted">
              Warehouse staff adjust available stock. If it falls under the threshold and there is no active request, the system creates one.
            </p>
          </Panel>
        )}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title="Request history">
          {history.length === 0 ? (
            <p className="p-4 text-sm text-muted">No requests yet.</p>
          ) : (
            <ul>
              {history.map((request) => (
                <li key={request.id} className="border-t border-line first:border-t-0">
                  <Link href={`/purchase-requests/${request.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[#faf7f1]">
                    <span>
                      <span className="block text-sm font-medium">{request.id}</span>
                      <span className="block text-xs text-muted">
                        {request.quantity} {product.unit} · {formatWhen(request.createdAt)}
                      </span>
                    </span>
                    <Badge tone={REQUEST_META[request.status].tone}>{REQUEST_META[request.status].label}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Movement history">
          {movements.length === 0 ? (
            <p className="p-4 text-sm text-muted">No movements yet.</p>
          ) : (
            <ul>
              {movements.map((movement) => (
                <li key={movement.id} className="border-t border-line px-4 py-3 first:border-t-0">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm font-medium">{movement.kind === "receipt" ? "Verified receipt" : "Adjustment"}</p>
                    <p className="font-mono text-sm tabular-nums">{signed(movement.quantity)}</p>
                  </div>
                  <p className="mt-1 text-sm text-muted">{movement.note}</p>
                  <p className="mt-1 text-xs text-muted">
                    {movement.actor} · {formatWhen(movement.at)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
