"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { GoogleAuthProvider, getAuth, signInWithEmailAndPassword, signInWithPopup } from "firebase/auth";
import { ListFrame, SortableHead } from "@/components/list-frame";
import { Badge, Button, Dialog, Field, PageHeader, Panel, Td, Th, fieldClass } from "@/components/ui";
import { getFirebaseApp } from "@/lib/firebase";
import { formatDate, formatMoney, formatNumber, formatWhen } from "@/lib/format";
import { paginate, sortByTime, useListQuery } from "@/lib/list";
import {
  SALES_ORDER_META,
  activeRequestFor,
  allows,
  currentUser,
  findProduct,
  salesOrderTotal,
  salesOrderUnits,
} from "@/lib/model";
import { useStore } from "@/lib/store";
import type { PaymentStatus, SalesChannel, SalesOrderStatus } from "@/lib/types";

const FILTERS: { id: string; label: string; status?: SalesOrderStatus }[] = [
  { id: "Status.All", label: "All sales orders" },
  { id: "Status.OutOfStock", label: "Out of stock (Escalated)", status: "out_of_stock_hold" },
  { id: "Status.Confirmed", label: "Confirmed (To pack)", status: "confirmed" },
  { id: "Status.Packed", label: "Packed (Ready to ship)", status: "packed" },
  { id: "Status.Shipped", label: "Shipped", status: "shipped" },
  { id: "Status.Delivered", label: "Delivered", status: "delivered" },
  { id: "Status.Cancelled", label: "Cancelled", status: "cancelled" },
];

const CHANNEL_LABEL: Record<SalesChannel, string> = {
  "store1920.com": "store1920.com",
  mobile_app: "Mobile App",
  manual: "Manual ERP",
};

const PAYMENT_META: Record<PaymentStatus, { label: string; tone: "good" | "warn" | "neutral" }> = {
  paid: { label: "Paid", tone: "good" },
  cod: { label: "COD", tone: "warn" },
  pending: { label: "Pending", tone: "neutral" },
};

export function SalesOrdersScreen() {
  const { state, dispatch, refresh, busy } = useStore();
  const list = useListQuery();
  const [query, setQuery] = useState("");
  const [channelFilter, setChannelFilter] = useState<"all" | SalesChannel>("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [webhookOpen, setWebhookOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const [syncEmail, setSyncEmail] = useState("store1920.com@gmail.com");
  const [syncPassword, setSyncPassword] = useState("");
  const [syncToken, setSyncToken] = useState("");
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncError, setSyncError] = useState("");
  const [liveSync, setLiveSync] = useState(false);
  const [lastLiveTick, setLastLiveTick] = useState("");
  const liveInFlight = useRef(false);
  const [banner, setBanner] = useState("");

  useEffect(() => {
    if (!liveSync) return;
    let cancelled = false;
    const timer = setInterval(async () => {
      if (cancelled || liveInFlight.current) return;
      liveInFlight.current = true;
      try {
        const auth = getAuth(getFirebaseApp());
        const fbUser = auth.currentUser;
        if (!fbUser) {
          setLiveSync(false);
          return;
        }
        const idToken = await fbUser.getIdToken();
        const res = await fetch("/api/sync/store1920", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: idToken, quick: true }),
        });
        if (!res.ok) return;
        const json = (await res.json()) as { summary?: { importedOrders?: number } };
        setLastLiveTick(new Date().toLocaleTimeString());
        if ((json.summary?.importedOrders ?? 0) > 0) {
          await refresh();
          setBanner(`Live sync imported ${json.summary?.importedOrders} new order(s) from store1920.com.`);
        }
      } catch {
        // Ignore transient network errors during 1s polling
      } finally {
        liveInFlight.current = false;
      }
    }, 1000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [liveSync, refresh]);
  const [error, setError] = useState("");

  // Form state for simulating a store1920.com order or creating a manual order
  const [channel, setChannel] = useState<SalesChannel>("store1920.com");
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>("paid");
  const [notes, setNotes] = useState("");
  const [draftLines, setDraftLines] = useState<{ productId: string; quantity: string }[]>([
    { productId: "", quantity: "1" },
  ]);

  const filtered = useMemo(() => {
    if (!state) return [];
    const selected = FILTERS.find((item) => item.id === list.filter);
    const needle = query.trim().toLowerCase();
    return state.salesOrders.filter((order) => {
      if (selected?.status && order.status !== selected.status) return false;
      if (channelFilter !== "all" && order.channel !== channelFilter) return false;
      if (!needle) return true;
      const productsMatch = order.lines.some((line) => {
        const product = findProduct(state, line.productId);
        return (
          product?.name.toLowerCase().includes(needle) ||
          product?.sku.toLowerCase().includes(needle)
        );
      });
      return (
        order.id.toLowerCase().includes(needle) ||
        order.externalOrderNumber.toLowerCase().includes(needle) ||
        order.customerName.toLowerCase().includes(needle) ||
        order.customerEmail.toLowerCase().includes(needle) ||
        productsMatch
      );
    });
  }, [state, list.filter, channelFilter, query]);

  if (!state) return null;
  const user = currentUser(state);
  if (!user) return null;

  const sorted = sortByTime(filtered, (order) => order.createdAt, list.sortOrder);
  const page = paginate(sorted, list.page, list.perPage);
  const canFulfill = allows(user.role, "salesOrder");

  const toPack = state.salesOrders.filter((o) => o.status === "confirmed").length;
  const packed = state.salesOrders.filter((o) => o.status === "packed").length;
  const inTransit = state.salesOrders.filter((o) => o.status === "shipped").length;
  const revenue = state.salesOrders
    .filter((o) => o.status !== "cancelled")
    .reduce((sum, o) => sum + salesOrderTotal(o), 0);

  async function submitOrder(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setBanner("");
    const lines = draftLines
      .map((l) => ({ productId: l.productId, quantity: Number(l.quantity) }))
      .filter((l) => l.productId && l.quantity > 0);
    if (!lines.length) {
      setError("Add at least one product with a positive quantity.");
      return;
    }
    const result = await dispatch({
      type: "createSalesOrder",
      channel,
      customerName,
      customerEmail,
      customerPhone,
      shippingAddress,
      paymentStatus,
      notes,
      lines,
    });
    if (!result.ok) {
      setError(result.error || "Could not create sales order.");
      return;
    }
    const so = result.data?.salesOrder as { id?: string; externalOrderNumber?: string } | undefined;
    const triggered = (result.data?.triggeredRequests as string[] | undefined) ?? [];
    const escalations = (result.data?.triggeredEscalations as string[] | undefined) ?? [];
    setCreateOpen(false);
    setBanner(
      escalations.length > 0
        ? `Order ${so?.id} (${so?.externalOrderNumber}) hit out-of-stock! Customer Support has been alerted via ${escalations.join(", ")} on Out-of-Stock Flow.`
        : triggered.length > 0
          ? `Order ${so?.id} (${so?.externalOrderNumber}) received from ${CHANNEL_LABEL[channel]}. Stock reserved & low-stock evaluator auto-created ${triggered.join(", ")} for Manager approval!`
          : `Order ${so?.id} (${so?.externalOrderNumber}) received from ${CHANNEL_LABEL[channel]} and stock reserved.`,
    );
  }

  const webhookSample = JSON.stringify(
    {
      externalOrderNumber: "<store1920 order number>",
      channel: "store1920.com",
      customerName: "<customer name>",
      customerEmail: "<customer email>",
      customerPhone: "<customer phone>",
      shippingAddress: "<shipping address>",
      paymentStatus: "paid",
      items: [{ sku: "<product SKU>", quantity: 1, unitPrice: 0 }],
    },
    null,
    2,
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-accent">Sales · store1920.com sync</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">Sales Orders</h1>
          <p className="mt-1 text-sm text-muted">
            Every order placed on <strong className="text-ink">store1920.com</strong> or the mobile app appears here, reserves stock immediately, and triggers low-stock purchasing if monitored stock falls below 20.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              if (liveSync) {
                setLiveSync(false);
                return;
              }
              try {
                const auth = getAuth(getFirebaseApp());
                if (!auth.currentUser) {
                  const provider = new GoogleAuthProvider();
                  provider.setCustomParameters({ login_hint: "store1920.com@gmail.com" });
                  await signInWithPopup(auth, provider);
                }
                setLiveSync(true);
              } catch (err) {
                setSyncError(err instanceof Error ? err.message : "Sign in with Google to enable live sync.");
                setSyncOpen(true);
              }
            }}
            className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition ${
              liveSync
                ? "border-[#b7ebc9] bg-[#e6f7ee] text-[#186a42]"
                : "border-line bg-white text-ink hover:bg-[#f5f8fc]"
            }`}
          >
            <span className={`h-2 w-2 rounded-full ${liveSync ? "animate-pulse bg-[#1f8a4c]" : "bg-[#cbd2e1]"}`} />
            {liveSync ? `Live 1s${lastLiveTick ? ` · ${lastLiveTick}` : ""}` : "Live Auto-Sync (1s)"}
          </button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setSyncError("");
              setSyncOpen(true);
            }}
          >
            Sync from store1920.com
          </Button>
          <Button type="button" variant="secondary" onClick={() => setWebhookOpen(true)}>
            Webhook API
          </Button>
          <Button
            type="button"
            onClick={() => {
              setError("");
              setCreateOpen(true);
            }}
          >
            + Simulate store1920.com order
          </Button>
        </div>
      </div>

      {banner ? (
        <div className="rounded-2xl border border-[#b7ebc9] bg-[#e6f7ee] px-4 py-3 text-sm text-[#1f6b45]">
          {banner}
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Total sales orders", value: formatNumber(state.salesOrders.length), hint: "All channels" },
          { label: "Confirmed (to pack)", value: formatNumber(toPack), hint: `${packed} packed ready to ship` },
          { label: "In transit (shipped)", value: formatNumber(inTransit), hint: "With courier" },
          { label: "Order value", value: formatMoney(revenue), hint: "Excluding cancelled" },
        ].map((card) => (
          <div key={card.label} className="rounded-2xl border border-line bg-white p-4">
            <p className="text-xs text-muted">{card.label}</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-ink">{card.value}</p>
            <p className="mt-1 text-xs text-muted">{card.hint}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["all", "All channels"],
              ["store1920.com", "store1920.com"],
              ["mobile_app", "Mobile App"],
              ["manual", "Manual ERP"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setChannelFilter(id)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                channelFilter === id
                  ? "bg-[#141a33] text-white"
                  : "bg-white text-muted ring-1 ring-black/5 hover:text-ink"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <ListFrame
        filters={FILTERS}
        filter={FILTERS.some((item) => item.id === list.filter) ? list.filter : "Status.All"}
        onFilter={list.setFilter}
        search={query}
        onSearch={setQuery}
        searchPlaceholder="Search SO#, store1920.com #, customer, or SKU"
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
        empty="No sales orders match this filter."
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-left text-[13px]">
            <thead className="bg-[#f7f8fb] text-[11px] uppercase tracking-wide text-muted">
              <tr>
                <Th>
                  <SortableHead label="Date" active order={list.sortOrder} onSort={list.toggleSort} />
                </Th>
                <Th>Sales Order</Th>
                <Th>Channel</Th>
                <Th>Customer</Th>
                <Th>Products Ordered</Th>
                <Th>Amount</Th>
                <Th>Payment</Th>
                <Th>Status</Th>
                <Th>Action</Th>
              </tr>
            </thead>
            <tbody>
              {page.rows.map((order) => {
                const statusMeta = SALES_ORDER_META[order.status];
                const payMeta = PAYMENT_META[order.paymentStatus];
                return (
                  <tr key={order.id} className="border-t border-line hover:bg-[#f5f9ff]">
                    <Td className="text-muted">{formatDate(order.createdAt)}</Td>
                    <Td>
                      <Link href={`/sales-orders/${order.id}`} className="font-semibold text-info hover:underline">
                        {order.id}
                      </Link>
                      <p className="font-mono text-[11px] text-muted">{order.externalOrderNumber}</p>
                    </Td>
                    <Td>
                      <Badge tone={order.channel === "store1920.com" ? "info" : "neutral"}>
                        {CHANNEL_LABEL[order.channel]}
                      </Badge>
                    </Td>
                    <Td>
                      <p className="font-medium text-ink">{order.customerName}</p>
                      <p className="text-xs text-muted">{order.customerEmail || order.customerPhone}</p>
                    </Td>
                    <Td>
                      <ul className="space-y-0.5 text-xs">
                        {order.lines.map((line) => {
                          const product = findProduct(state, line.productId);
                          return (
                            <li key={line.productId} className="text-ink">
                              <span className="font-semibold tabular-nums">{line.quantity}×</span>{" "}
                              <Link href={`/inventory/${line.productId}`} className="hover:text-accent hover:underline">
                                {product?.name ?? line.productId}
                              </Link>
                              <span className="ml-1 font-mono text-[10px] text-muted">{product?.sku}</span>
                            </li>
                          );
                        })}
                      </ul>
                    </Td>
                    <Td className="tabular-nums font-medium">
                      {formatMoney(salesOrderTotal(order))}
                      <p className="text-[11px] font-normal text-muted">{salesOrderUnits(order)} units</p>
                    </Td>
                    <Td>
                      <Badge tone={payMeta.tone}>{payMeta.label}</Badge>
                    </Td>
                    <Td>
                      <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
                    </Td>
                    <Td>
                      {canFulfill && order.status === "confirmed" ? (
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={busy}
                          onClick={() =>
                            void dispatch({ type: "updateSalesOrderStatus", salesOrderId: order.id, status: "packed" })
                          }
                        >
                          Mark packed
                        </Button>
                      ) : canFulfill && order.status === "packed" ? (
                        <Link href={`/sales-orders/${order.id}`} className="text-xs font-medium text-accent hover:underline">
                          Ship order
                        </Link>
                      ) : canFulfill && order.status === "shipped" ? (
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={busy}
                          onClick={() =>
                            void dispatch({ type: "updateSalesOrderStatus", salesOrderId: order.id, status: "delivered" })
                          }
                        >
                          Delivered
                        </Button>
                      ) : (
                        <Link href={`/sales-orders/${order.id}`} className="text-xs text-muted hover:text-ink">
                          View
                        </Link>
                      )}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </ListFrame>

      <Dialog open={createOpen} title="Simulate incoming store1920.com order" onClose={() => setCreateOpen(false)}>
        <form className="space-y-3" onSubmit={submitOrder}>
          <p className="text-xs text-muted">
            Tip: Ordering an <strong className="text-bad">OUT OF STOCK</strong> item (one with no stock available) places the order on hold and immediately alerts <strong className="text-ink">Customer Support</strong> on the Out-of-Stock Flow!
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Channel">
              <select className={fieldClass} value={channel} onChange={(e) => setChannel(e.target.value as SalesChannel)}>
                <option value="store1920.com">store1920.com</option>
                <option value="mobile_app">Mobile App</option>
                <option value="manual">Manual ERP</option>
              </select>
            </Field>
            <Field label="Payment">
              <select className={fieldClass} value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}>
                <option value="paid">Paid online</option>
                <option value="cod">Cash on delivery</option>
                <option value="pending">Pending</option>
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Customer name">
              <input className={fieldClass} value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
            </Field>
            <Field label="Customer email">
              <input className={fieldClass} value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Phone">
              <input className={fieldClass} value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} />
            </Field>
            <Field label="Shipping address">
              <input className={fieldClass} value={shippingAddress} onChange={(e) => setShippingAddress(e.target.value)} />
            </Field>
          </div>

          <div className="space-y-2 rounded-xl border border-line bg-[#f7f8fb] p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted">Order items</span>
              <button
                type="button"
                className="text-xs font-medium text-accent hover:underline"
                onClick={() =>
                  setDraftLines((prev) => [...prev, { productId: state.products[0]?.id ?? "", quantity: "1" }])
                }
              >
                + Add item
              </button>
            </div>
            {draftLines.map((line, index) => (
              <div key={index} className="grid grid-cols-[1fr_84px_auto] items-center gap-2">
                <select
                  className={fieldClass}
                  value={line.productId}
                  onChange={(e) =>
                    setDraftLines((prev) =>
                      prev.map((item, idx) => (idx === index ? { ...item, productId: e.target.value } : item)),
                    )
                  }
                >
                  {state.products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.sku}) · {p.available === 0 ? "OUT OF STOCK (alerts CS)" : `${p.available} avail`}
                    </option>
                  ))}
                </select>
                <input
                  className={fieldClass}
                  inputMode="numeric"
                  value={line.quantity}
                  onChange={(e) =>
                    setDraftLines((prev) =>
                      prev.map((item, idx) => (idx === index ? { ...item, quantity: e.target.value } : item)),
                    )
                  }
                  aria-label="Quantity"
                />
                {draftLines.length > 1 ? (
                  <button
                    type="button"
                    className="text-xs text-bad hover:underline"
                    onClick={() => setDraftLines((prev) => prev.filter((_, idx) => idx !== index))}
                  >
                    Remove
                  </button>
                ) : null}
              </div>
            ))}
          </div>

          <Field label="Order note">
            <input className={fieldClass} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
          {error ? <p className="text-sm text-bad">{error}</p> : null}
          <Button type="submit" disabled={busy}>
            {busy ? "Creating…" : "Receive order into ERP"}
          </Button>
        </form>
      </Dialog>

      <Dialog open={webhookOpen} title="store1920.com Webhook Endpoint" onClose={() => setWebhookOpen(false)}>
        <div className="space-y-3 text-sm">
          <p className="text-muted">
            Configure your <strong className="text-ink">store1920.com</strong> checkout webhook to POST new customer orders to:
          </p>
          <code className="block rounded-xl bg-[#141a33] px-3.5 py-2.5 font-mono text-xs text-white">
            POST /api/webhooks/store1920
          </code>
          <p className="text-xs text-muted">
            Items are matched by <code className="font-mono text-ink">sku</code> or <code className="font-mono text-ink">productId</code>. Stock is immediately reserved and monitored products falling below 20 automatically create a Purchase Request.
          </p>
          <pre className="max-h-60 overflow-auto rounded-xl border border-line bg-[#f7f8fb] p-3 font-mono text-[11px] text-ink">
            {webhookSample}
          </pre>
        </div>
      </Dialog>

      <Dialog open={syncOpen} title="Import live orders from store1920.com" onClose={() => setSyncOpen(false)}>
        <div className="space-y-4">
          <p className="text-xs text-muted">
            Sign in with your <strong className="text-ink">store1920.com@gmail.com</strong> Google account (Firebase{" "}
            <code className="font-mono text-ink">store1920-7d673</code>) to pull live orders &amp; customers into your local SQLite database.
          </p>

          <button
            type="button"
            disabled={syncBusy}
            onClick={async () => {
              setSyncError("");
              setSyncBusy(true);
              try {
                const auth = getAuth(getFirebaseApp());
                const provider = new GoogleAuthProvider();
                provider.setCustomParameters({ login_hint: "store1920.com@gmail.com" });
                const cred = await signInWithPopup(auth, provider);
                const idToken = await cred.user.getIdToken();
                const res = await fetch("/api/sync/store1920", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ token: idToken }),
                });
                const json = (await res.json()) as {
                  error?: string;
                  summary?: { fetchedOrders: number; importedOrders: number; addedProducts: number; fetchedCustomers: number };
                };
                if (!res.ok) {
                  setSyncError(json.error || "Import failed.");
                  return;
                }
                await refresh();
                setSyncOpen(false);
                setBanner(
                  `Synced from store1920.com: ${json.summary?.importedOrders ?? 0} new orders imported (${json.summary?.fetchedOrders ?? 0} total fetched), ${json.summary?.addedProducts ?? 0} products added, ${json.summary?.fetchedCustomers ?? 0} customers backed up.`,
                );
              } catch (err) {
                setSyncError(err instanceof Error ? err.message : "Google sign-in failed.");
              } finally {
                setSyncBusy(false);
              }
            }}
            className="flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-line bg-white px-4 text-sm font-semibold text-ink shadow-sm transition hover:bg-[#f7f8fb] disabled:opacity-50"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
              <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3.01h3.88c2.27-2.09 3.58-5.17 3.58-8.84Z" />
              <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3.01c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.27v3.1A12 12 0 0 0 12 24Z" />
              <path fill="#FBBC05" d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.8.14-1.57.38-2.29V6.61H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.39l4.01-3.1Z" />
              <path fill="#EA4335" d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.61l4.01 3.1C6.23 6.87 8.88 4.76 12 4.76Z" />
            </svg>
            {syncBusy ? "Signing in & importing…" : "Sign in with Google & Import"}
          </button>

          {syncError ? <p className="rounded-lg bg-[#fdecec] px-3 py-2 text-xs text-bad">{syncError}</p> : null}

          <details className="border-t border-line pt-2">
            <summary className="cursor-pointer text-xs font-medium text-muted hover:text-ink">
              Or use email/password or paste a Firebase token
            </summary>
            <form
              className="mt-3 space-y-3"
              onSubmit={async (event) => {
                event.preventDefault();
                setSyncError("");
                setSyncBusy(true);
                try {
                  let idToken = syncToken.trim();
                  if (!idToken) {
                    if (!syncEmail.trim() || !syncPassword) {
                      setSyncError("Enter your store1920.com seller email & password, or paste a Firebase ID token.");
                      return;
                    }
                    const auth = getAuth(getFirebaseApp());
                    const cred = await signInWithEmailAndPassword(auth, syncEmail.trim(), syncPassword);
                    idToken = await cred.user.getIdToken();
                  }
                  const res = await fetch("/api/sync/store1920", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ token: idToken }),
                  });
                  const json = (await res.json()) as {
                    error?: string;
                    summary?: { fetchedOrders: number; importedOrders: number; addedProducts: number; fetchedCustomers: number };
                  };
                  if (!res.ok) {
                    setSyncError(json.error || "Import failed.");
                    return;
                  }
                  await refresh();
                  setSyncOpen(false);
                  setBanner(
                    `Synced from store1920.com: ${json.summary?.importedOrders ?? 0} new orders imported (${json.summary?.fetchedOrders ?? 0} total fetched), ${json.summary?.addedProducts ?? 0} products added, ${json.summary?.fetchedCustomers ?? 0} customers backed up.`,
                  );
                } catch (err) {
                  setSyncError(err instanceof Error ? err.message : "Could not sign in to store1920.com Firebase.");
                } finally {
                  setSyncBusy(false);
                }
              }}
            >
              <Field label="Seller email">
                <input
                  className={fieldClass}
                  type="email"
                  value={syncEmail}
                  onChange={(e) => setSyncEmail(e.target.value)}
                  placeholder="store1920.com@gmail.com"
                />
              </Field>
              <Field label="Seller password">
                <input
                  className={fieldClass}
                  type="password"
                  value={syncPassword}
                  onChange={(e) => setSyncPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </Field>
              <Field label="Or paste Firebase ID token (optional)">
                <input
                  className={fieldClass}
                  value={syncToken}
                  onChange={(e) => setSyncToken(e.target.value)}
                  placeholder="eyJhbGciOiJSUzI1NiIs..."
                />
              </Field>
              <Button type="submit" disabled={syncBusy}>
                {syncBusy ? "Importing…" : "Import with credentials"}
              </Button>
            </form>
          </details>
        </div>
      </Dialog>
    </div>
  );
}

export function SalesOrderDetailScreen({ id }: { id: string }) {
  const { state, dispatch, busy } = useStore();
  const [carrier, setCarrier] = useState("Aramex Express");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [error, setError] = useState("");

  if (!state) return null;
  const user = currentUser(state);
  const order = state.salesOrders.find((item) => item.id === id);
  if (!user || !order) {
    return (
      <PageHeader
        title="Sales order not found"
        description="That sales order does not exist."
        actions={
          <Link href="/sales-orders" className="text-sm font-medium text-accent">
            Back to sales orders
          </Link>
        }
      />
    );
  }

  const statusMeta = SALES_ORDER_META[order.status];
  const payMeta = PAYMENT_META[order.paymentStatus];
  const canFulfill = allows(user.role, "salesOrder");
  const stages: SalesOrderStatus[] = ["confirmed", "packed", "shipped", "delivered"];
  const stageIndex = stages.indexOf(order.status);

  async function move(nextStatus: SalesOrderStatus) {
    setError("");
    const result = await dispatch({
      type: "updateSalesOrderStatus",
      salesOrderId: order!.id,
      status: nextStatus,
      carrier: nextStatus === "shipped" ? carrier : undefined,
      trackingNumber: nextStatus === "shipped" ? trackingNumber : undefined,
    });
    if (!result.ok) setError(result.error || "Could not update status.");
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={`${CHANNEL_LABEL[order.channel]} · ${order.externalOrderNumber}`}
        title={order.id}
        description={`Placed by ${order.customerName} on ${formatWhen(order.createdAt)}`}
        actions={
          <>
            <Badge tone={payMeta.tone}>{payMeta.label}</Badge>
            <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
            <Link href="/sales-orders" className="text-sm font-medium text-accent">
              All sales orders
            </Link>
          </>
        }
      />

      {order.status !== "cancelled" ? (
        <div className="grid grid-cols-4 gap-2 rounded-2xl border border-line bg-white p-4">
          {stages.map((stage, idx) => {
            const done = idx <= stageIndex;
            return (
              <div key={stage} className="flex items-center gap-2">
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                    done ? "bg-accent text-white" : "bg-[#eef1f7] text-muted"
                  }`}
                >
                  {idx + 1}
                </span>
                <span className={`text-xs font-medium capitalize ${done ? "text-ink" : "text-muted"}`}>
                  {stage}
                </span>
              </div>
            );
          })}
        </div>
      ) : null}

      {error ? <p className="rounded-xl bg-[#fdecec] px-4 py-2 text-sm text-bad">{error}</p> : null}

      <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
        <Panel title="Ordered products">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#f7f8fb] text-[11px] uppercase tracking-wide text-muted">
                <tr>
                  <Th>Product</Th>
                  <Th>Qty</Th>
                  <Th>Unit price</Th>
                  <Th>Line total</Th>
                  <Th>Live stock</Th>
                </tr>
              </thead>
              <tbody>
                {order.lines.map((line) => {
                  const product = findProduct(state, line.productId);
                  const openPr = product ? activeRequestFor(state, product.id, product.location) : undefined;
                  return (
                    <tr key={line.productId} className="border-t border-line">
                      <Td>
                        <Link href={`/inventory/${line.productId}`} className="font-medium text-info hover:underline">
                          {product?.name ?? line.productId}
                        </Link>
                        <p className="font-mono text-xs text-muted">{product?.sku}</p>
                        {openPr ? (
                          <Link
                            href={`/purchase-requests/${openPr.id}`}
                            className="mt-1 inline-block text-xs font-medium text-[#b86e00] hover:underline"
                          >
                            Low-stock PR open: {openPr.id}
                          </Link>
                        ) : null}
                      </Td>
                      <Td className="tabular-nums font-medium">{line.quantity}</Td>
                      <Td className="tabular-nums">{formatMoney(line.unitPrice)}</Td>
                      <Td className="tabular-nums font-semibold">{formatMoney(line.quantity * line.unitPrice)}</Td>
                      <Td className="tabular-nums text-xs text-muted">
                        {product ? `${product.available} avail · ${product.reserved} res` : "—"}
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-line px-4 py-3 text-sm">
            <span className="text-muted">Order total ({salesOrderUnits(order)} units)</span>
            <span className="text-base font-semibold tabular-nums text-ink">{formatMoney(salesOrderTotal(order))}</span>
          </div>
        </Panel>

        <div className="space-y-4">
          <Panel title="Customer & shipping">
            <dl className="space-y-2.5 p-4 text-sm">
              <div>
                <dt className="text-xs text-muted">Customer</dt>
                <dd className="font-medium text-ink">{order.customerName}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Contact</dt>
                <dd className="text-ink">{[order.customerEmail, order.customerPhone].filter(Boolean).join(" · ") || "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Shipping address</dt>
                <dd className="text-ink">{order.shippingAddress || "—"}</dd>
              </div>
              {order.carrier || order.trackingNumber ? (
                <div>
                  <dt className="text-xs text-muted">Courier &amp; tracking</dt>
                  <dd className="font-mono text-xs text-ink">
                    {order.carrier} {order.trackingNumber ? `· ${order.trackingNumber}` : ""}
                  </dd>
                </div>
              ) : null}
              {order.notes ? (
                <div>
                  <dt className="text-xs text-muted">Notes</dt>
                  <dd className="text-muted">{order.notes}</dd>
                </div>
              ) : null}
            </dl>
          </Panel>

          {canFulfill && order.status !== "delivered" && order.status !== "cancelled" ? (
            <Panel title="Fulfillment actions">
              <div className="space-y-3 p-4">
                {order.status === "confirmed" ? (
                  <Button type="button" disabled={busy} onClick={() => void move("packed")}>
                    Mark as packed
                  </Button>
                ) : null}

                {order.status === "packed" ? (
                  <div className="space-y-2.5">
                    <Field label="Courier / carrier">
                      <input className={fieldClass} value={carrier} onChange={(e) => setCarrier(e.target.value)} />
                    </Field>
                    <Field label="Tracking number">
                      <input
                        className={fieldClass}
                        value={trackingNumber}
                        onChange={(e) => setTrackingNumber(e.target.value)}
                        placeholder="ARX-992014..."
                      />
                    </Field>
                    <Button type="button" disabled={busy} onClick={() => void move("shipped")}>
                      Dispatch &amp; mark shipped
                    </Button>
                  </div>
                ) : null}

                {order.status === "shipped" ? (
                  <Button type="button" disabled={busy} onClick={() => void move("delivered")}>
                    Confirm delivered (release reservation)
                  </Button>
                ) : null}

                {order.status === "confirmed" || order.status === "packed" ? (
                  <div className="border-t border-line pt-3">
                    <Button type="button" variant="danger" disabled={busy} onClick={() => void move("cancelled")}>
                      Cancel order &amp; return stock
                    </Button>
                  </div>
                ) : null}
              </div>
            </Panel>
          ) : null}
        </div>
      </div>
    </div>
  );
}
