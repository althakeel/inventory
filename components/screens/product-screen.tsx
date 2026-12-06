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
  const { state, dispatch, busy } = useStore();
  const [delta, setDelta] = useState("-1");
  const [note, setNote] = useState("");
  const [threshold, setThreshold] = useState("");
  const [reorderQuantity, setReorderQuantity] = useState("");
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
  const active = activeRequestFor(state, product.id, product.location);
  const history = [...state.requests.filter((request) => request.productId === product.id)].sort(
    (a, b) => b.createdAt.localeCompare(a.createdAt),
  );
  const movements = state.movements.filter((movement) => movement.productId === product.id);
  const nextAvailable = product.available + Number(delta || 0);
  const willRequest =
    product.monitored &&
    Number.isInteger(Number(delta)) &&
    nextAvailable >= 0 &&
    nextAvailable < product.threshold &&
    !active;

  async function adjust(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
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
    const result = await dispatch({ type: "adjustStock", productId: id, delta: change, note });
    if (!result.ok) {
      setError(result.error || "Could not adjust stock.");
      return;
    }
    setNote("");
    setMessage(
      willRequest
        ? "Stock committed & low-stock evaluator created an automatic purchase request for Manager review."
        : "Stock committed on server.",
    );
  }

  async function saveConfig(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    const nextThreshold = Number(threshold || product?.threshold);
    const nextReorder = Number(reorderQuantity || product?.reorderQuantity);
    const result = await dispatch({
      type: "updateProductConfig",
      productId: id,
      threshold: nextThreshold,
      reorderQuantity: nextReorder,
    });
    if (!result.ok) {
      setError(result.error || "Could not save settings.");
      return;
    }
    setMessage("Monitoring & reorder settings saved.");
  }

  return (
    <div>
      <PageHeader
        eyebrow={`${product.category} · ${product.location}`}
        title={product.name}
        description={`${product.sku} · Supplied by ${supplier?.name ?? "—"}`}
        actions={
          <>
            <Badge tone={product.monitored ? "info" : "neutral"}>
              {product.monitored ? "Monitored" : "Not monitored"}
            </Badge>
            <Badge tone={level.tone}>{level.label}</Badge>
            <Link href="/inventory" className="text-sm font-medium text-accent">
              All products
            </Link>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {[
          ["Available", product.available],
          ["Reserved", product.reserved],
          ["Incoming (PO)", product.incoming],
          ["Trigger (<)", product.threshold],
          ["Reorder qty", product.reorderQuantity],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-2xl border border-line bg-card p-4">
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted">{label}</p>
            <p className="mt-2 text-3xl font-semibold tabular-nums">{value}</p>
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <Panel title="Replenishment & low-stock rule">
          <div className="space-y-4 p-4">
            {active ? (
              <div className="rounded-xl border border-line bg-[#f7f8fb] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium">Open request {active.id} ({active.location})</p>
                  <Badge tone={REQUEST_META[active.status].tone}>{REQUEST_META[active.status].label}</Badge>
                </div>
                <p className="mt-1 text-sm text-muted">
                  {active.quantity} {product.unit} · {active.source} · {active.createdBy}
                </p>
                <p className="mt-1 text-xs text-muted">
                  Duplicate control active: a second open request for this product &amp; location is blocked.
                </p>
                <Link href={`/purchase-requests/${active.id}`} className="mt-2 inline-block text-sm font-medium text-accent">
                  Open request
                </Link>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-line p-3 text-sm text-muted">
                No active purchase request for {product.location}.
                {history[0]?.status === "rejected"
                  ? " The last request was rejected, so a corrected request can be created."
                  : null}{" "}
                Predefined reorder quantity is <strong className="text-ink">{suggestedQty(product)} {product.unit}</strong>.
                {allows(user.role, "createRequest") ? (
                  <div className="mt-3">
                    <Button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        const result = await dispatch({
                          type: "createRequest",
                          productId: product.id,
                          quantity: suggestedQty(product),
                          comment: "",
                        });
                        if (result.ok) setMessage("Purchase request created and routed to Manager.");
                        else setError(result.error || "Could not create request.");
                      }}
                    >
                      Create manual request
                    </Button>
                  </div>
                ) : null}
              </div>
            )}

            {allows(user.role, "setThreshold") ? (
              <div className="space-y-3 border-t border-line pt-4">
                <div className="flex flex-wrap items-center justify-between gap-3 sm:flex-nowrap">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink">Automatic low-stock monitoring</p>
                    <p className="text-xs text-muted">
                      Only monitored products trigger an automatic request when stock falls below {product.threshold}.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant={product.monitored ? "secondary" : "primary"}
                    className="shrink-0 whitespace-nowrap"
                    disabled={busy}
                    onClick={async () => {
                      const result = await dispatch({
                        type: "updateProductConfig",
                        productId: product.id,
                        monitored: !product.monitored,
                      });
                      if (result.ok) {
                        setMessage(!product.monitored ? "Product added to automatic monitoring." : "Product excluded from automatic monitoring.");
                      }
                    }}
                  >
                    {product.monitored ? "Monitored (Turn off)" : "Excluded (Turn on)"}
                  </Button>
                </div>

                <form className="space-y-3" onSubmit={saveConfig}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Threshold" hint="Triggers strictly below this number.">
                      <input
                        className={fieldClass}
                        inputMode="numeric"
                        value={threshold || String(product.threshold)}
                        onChange={(event) => setThreshold(event.target.value)}
                      />
                    </Field>
                    <Field label="Predefined reorder qty" hint="Used by automatic evaluator.">
                      <input
                        className={fieldClass}
                        inputMode="numeric"
                        value={reorderQuantity || String(product.reorderQuantity)}
                        onChange={(event) => setReorderQuantity(event.target.value)}
                      />
                    </Field>
                  </div>
                  <div className="flex justify-end">
                    <Button type="submit" variant="secondary" disabled={busy}>
                      Save rules
                    </Button>
                  </div>
                </form>
              </div>
            ) : null}
          </div>
        </Panel>

        {allows(user.role, "adjustStock") ? (
          <Panel title="Commit stock change">
            <form className="space-y-3 p-4" onSubmit={adjust}>
              <Field label="Change" hint="Negative removes stock (e.g. -1 from 20 -> 19 triggers auto PR if monitored).">
                <input className={fieldClass} inputMode="numeric" value={delta} onChange={(event) => setDelta(event.target.value)} />
              </Field>
              <Field label="Reason / note">
                <input className={fieldClass} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Order dispatch, cycle count, sample" />
              </Field>
              <p className="text-sm text-muted">
                New available: <strong className="text-ink">{Number.isFinite(nextAvailable) ? nextAvailable : "—"}</strong>
                {willRequest
                  ? ` · Below ${product.threshold} — will automatically create a PR for ${product.reorderQuantity} ${product.unit}.`
                  : !product.monitored && nextAvailable < product.threshold
                    ? " · Product is not monitored, so no automatic PR will be created."
                    : nextAvailable === product.threshold
                      ? ` · At exactly ${product.threshold}, no automatic PR is created.`
                      : ""}
              </p>
              {error ? <p className="text-sm text-bad">{error}</p> : null}
              {message ? <p className="text-sm text-good">{message}</p> : null}
              <Button type="submit" disabled={busy}>
                {busy ? "Updating…" : "Commit stock update"}
              </Button>
            </form>
          </Panel>
        ) : (
          <Panel title="Stock update control">
            <p className="p-4 text-sm text-muted">
              Only Stock / Receiving staff or Administrators commit stock adjustments. Purchase orders and unverified deliveries never increase sellable stock.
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
                  <Link href={`/purchase-requests/${request.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[#f7f8fb]">
                    <span>
                      <span className="block text-sm font-medium">{request.id}</span>
                      <span className="block text-xs text-muted">
                        {request.quantity} {product.unit} · {request.source} · {formatWhen(request.createdAt)}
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
                    <p className="text-sm font-medium">
                      {movement.kind === "receipt"
                        ? "Verified receipt"
                        : movement.kind === "sale"
                          ? "Sales order"
                          : "Stock adjustment"}
                    </p>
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
