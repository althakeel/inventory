"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { cx } from "@/components/ui";
import { formatMoney, formatNumber, formatWhen } from "@/lib/format";
import { isOrderOverdue, salesOrderTotal, stockLevel } from "@/lib/model";
import type { Product, PurchaseOrder, State } from "@/lib/types";

type Band = "in" | "low" | "out";
type Filter = "all" | Band;
type SortKey = "name" | "sku" | "category" | "location" | "units" | "status";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const STATUS_LABEL: Record<Band, string> = {
  in: "In stock",
  low: "Low stock",
  out: "Out of stock",
};

const BAND_COLOR: Record<Band, string> = {
  in: "#34c38f",
  low: "#f5a524",
  out: "#ef5b5b",
};

const BAND_PILL: Record<Band, string> = {
  in: "bg-[#e6f7ee] text-[#1f8a4c]",
  low: "bg-[#fff4e0] text-[#b86e00]",
  out: "bg-[#fdecec] text-[#d14343]",
};

const MARK: Record<string, string> = {
  Ceramics: "bg-[#f97360]",
  Textiles: "bg-[#34c38f]",
  Cookware: "bg-[#408dfb]",
  Fragrance: "bg-[#7c5cf0]",
};

const CARD = "rounded-3xl bg-white ring-1 ring-black/5 shadow-[0_8px_24px_-12px_rgba(20,26,51,0.12)]";

function bandOf(product: { available: number; threshold: number }): Band {
  const level = stockLevel(product);
  if (level === "out") return "out";
  if (level === "low") return "low";
  return "in";
}

function changePercent(current: number, previous: number) {
  if (previous === 0) return current === 0 ? 0 : 100;
  return ((current - previous) / previous) * 100;
}

function orderValue(order: PurchaseOrder) {
  return order.lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);
}

function initials(name: string) {
  return name
    .split(" ")
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function Change({ value }: { value: number }) {
  if (value === 0) {
    return <span className="rounded-full bg-[#f1f3f8] px-2 py-0.5 text-[11px] font-medium text-[#8b93a7]">0.0%</span>;
  }
  const up = value > 0;
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium",
        up ? "bg-[#e6f7ee] text-[#1f8a4c]" : "bg-[#fdecec] text-[#d14343]",
      )}
    >
      <span className="text-[9px]">{up ? "▲" : "▼"}</span>
      {Math.abs(value).toFixed(1)}%
    </span>
  );
}

function StatCard({
  label,
  value,
  change,
  href,
  share,
  caption,
  color,
  dark = false,
}: {
  label: string;
  value: number;
  change: number;
  href: string;
  share: number;
  caption: string;
  color: string;
  dark?: boolean;
}) {
  const percent = Math.round(Math.min(Math.max(share, 0), 1) * 100);
  return (
    <Link
      href={href}
      className={cx(
        "group rounded-3xl p-5 transition hover:-translate-y-px",
        dark
          ? "bg-[#141a33] text-white shadow-[0_18px_40px_-18px_rgba(20,26,51,0.6)] ring-1 ring-white/5"
          : cx(CARD, "text-ink hover:shadow-[0_14px_30px_-14px_rgba(20,26,51,0.2)]"),
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <span className={cx("flex items-center gap-2 text-sm", dark ? "text-white/70" : "text-muted")}>
          <span className="h-2 w-2 rounded-full" style={{ background: color }} aria-hidden />
          {label}
        </span>
        <Change value={change} />
      </div>
      <p className="mt-4 text-3xl font-semibold tracking-tight tabular-nums">{formatNumber(value)}</p>
      <div className={cx("mt-4 h-1.5 overflow-hidden rounded-full", dark ? "bg-white/10" : "bg-[#eef1f7]")}>
        <div className="h-full rounded-full" style={{ width: `${percent}%`, background: color }} />
      </div>
      <p className={cx("mt-2 text-xs", dark ? "text-white/50" : "text-[#98a2b3]")}>{caption}</p>
    </Link>
  );
}

function Figure({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="rounded-2xl bg-[#f7f8fb] p-3.5">
      <p className="flex items-center gap-1.5 text-xs text-muted">
        <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} aria-hidden />
        {label}
      </p>
      <p className="mt-1.5 truncate text-sm font-semibold tabular-nums text-ink">{value}</p>
    </div>
  );
}

const FULL_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function CashFlow({
  months,
  selected,
  todayIndex,
  onSelect,
}: {
  months: { label: string; income: number; expense: number }[];
  selected: number;
  todayIndex: number;
  onSelect: (index: number) => void;
}) {
  const width = 640;
  const height = 220;
  const padBottom = 28;
  const padTop = 12;
  const barWidth = 22;
  const peak = Math.max(...months.map((month) => month.income + month.expense), 1);
  const inner = height - padTop - padBottom;
  const slot = width / months.length;
  const current = months[selected];
  const net = current.income - current.expense;

  return (
    <section className={cx(CARD, "p-6")}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-ink">Cash flow</h2>
          <p className="mt-1 text-sm text-muted">Sales income against purchase orders</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden items-center gap-3 text-xs text-muted sm:flex">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#7c5cf0]" />
              Income
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#ef5b5b]" />
              Expenses
            </span>
          </span>
          <div className="inline-flex items-center gap-1 rounded-full border border-[#e4e8f0] bg-white p-1 shadow-sm">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => onSelect(Math.max(0, selected - 1))}
              disabled={selected === 0}
              className="flex h-7 w-7 items-center justify-center rounded-full text-base text-ink transition hover:bg-[#f1f3f8] disabled:opacity-30 disabled:hover:bg-transparent"
            >
              ‹
            </button>
            <span className="min-w-[96px] text-center text-xs font-semibold text-ink" aria-live="polite">
              {FULL_MONTHS[selected]}
            </span>
            <button
              type="button"
              aria-label="Next month"
              onClick={() => onSelect(Math.min(months.length - 1, selected + 1))}
              disabled={selected === months.length - 1}
              className="flex h-7 w-7 items-center justify-center rounded-full text-base text-ink transition hover:bg-[#f1f3f8] disabled:opacity-30 disabled:hover:bg-transparent"
            >
              ›
            </button>
          </div>
          {selected !== todayIndex ? (
            <button
              type="button"
              onClick={() => onSelect(todayIndex)}
              className="h-8 rounded-full bg-accent-soft px-3 text-xs font-medium text-[#1b6de0] transition hover:bg-[#dbe7ff]"
            >
              Today
            </button>
          ) : null}
        </div>
      </div>

      <div className="mt-5 grid grid-cols-3 gap-3">
        <Figure label="Income" value={formatMoney(current.income)} color="#7c5cf0" />
        <Figure label="Expenses" value={formatMoney(current.expense)} color="#ef5b5b" />
        <Figure label="Net" value={formatMoney(net)} color={net >= 0 ? "#1f8a4c" : "#d14343"} />
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="mt-6 block h-auto w-full"
        role="img"
        aria-label="Monthly income and expenses"
      >
        <line x1={0} x2={width} y1={padTop + inner} y2={padTop + inner} stroke="#eef1f7" />
        {months.map((month, index) => {
          const total = month.income + month.expense;
          const barHeight = Math.max((total / peak) * inner, total > 0 ? 4 : 2);
          const x = index * slot + (slot - barWidth) / 2;
          const y = padTop + inner - barHeight;
          const active = index === selected;
          const expenseHeight = total > 0 ? (month.expense / total) * barHeight : 0;
          const incomeFill = active ? "#7c5cf0" : "#e6e9f2";
          const expenseFill = active ? "#ef5b5b" : "#f2f4f9";
          return (
            <g key={month.label} onClick={() => onSelect(index)} className="cursor-pointer">
              <rect x={index * slot} y={0} width={slot} height={height} fill="transparent" />
              <rect x={x} y={y} width={barWidth} height={barHeight} rx={7} fill={incomeFill} />
              {expenseHeight > 0 ? (
                <rect x={x} y={y} width={barWidth} height={expenseHeight} rx={7} fill={expenseFill} />
              ) : null}
              <text
                x={x + barWidth / 2}
                y={height - 8}
                textAnchor="middle"
                fill={active ? "#1c2340" : "#98a2b3"}
                fontSize="11"
                fontWeight={active ? 600 : 400}
              >
                {month.label}
              </text>
            </g>
          );
        })}
      </svg>
    </section>
  );
}

function StockHealth({ counts }: { counts: Record<Band, number> }) {
  const total = counts.in + counts.low + counts.out;
  const radius = 70;
  const circumference = 2 * Math.PI * radius;
  const order: Band[] = ["in", "low", "out"];
  let consumed = 0;
  const arcs = order.map((band) => {
    const fraction = total === 0 ? 0 : counts[band] / total;
    const length = fraction * circumference;
    const arc = { band, length, start: consumed };
    consumed += length;
    return arc;
  });

  return (
    <section className={cx(CARD, "flex flex-col p-6")}>
      <h2 className="text-base font-semibold text-ink">Stock health</h2>
      <p className="mt-1 text-sm text-muted">Share of products by stock level</p>

      <div className="mt-5 flex justify-center">
        <svg viewBox="0 0 200 200" className="h-48 w-48" role="img" aria-label="Share of products in stock, low, and out of stock">
          <circle cx="100" cy="100" r={radius} fill="none" stroke="#f1f3f8" strokeWidth="22" />
          <g transform="rotate(-90 100 100)">
            {arcs.map((arc) =>
              arc.length <= 0 ? null : (
                <circle
                  key={arc.band}
                  cx="100"
                  cy="100"
                  r={radius}
                  fill="none"
                  stroke={BAND_COLOR[arc.band]}
                  strokeWidth="22"
                  strokeDasharray={`${Math.max(arc.length - 4, 0)} ${circumference}`}
                  strokeDashoffset={-arc.start}
                />
              ),
            )}
          </g>
          <text x="100" y="96" textAnchor="middle" fill="#1c2340" fontSize="28" fontWeight="600">
            {formatNumber(total)}
          </text>
          <text x="100" y="118" textAnchor="middle" fill="#8b93a7" fontSize="11">
            products
          </text>
        </svg>
      </div>

      <ul className="mt-5 space-y-2">
        {order.map((band) => {
          const percent = total === 0 ? 0 : Math.round((counts[band] / total) * 100);
          return (
            <li key={band} className="flex items-center justify-between rounded-xl bg-[#f7f8fb] px-3.5 py-2.5 text-sm">
              <span className="flex items-center gap-2 text-ink">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: BAND_COLOR[band] }} aria-hidden />
                {STATUS_LABEL[band]}
              </span>
              <span className="tabular-nums">
                <span className="font-semibold text-ink">{formatNumber(counts[band])}</span>
                <span className="ml-2 text-xs text-muted">{percent}%</span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function StatusPill({ band }: { band: Band }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium", BAND_PILL[band])}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: BAND_COLOR[band] }} aria-hidden />
      {STATUS_LABEL[band]}
    </span>
  );
}

function SortHead({ label, active, asc, onClick }: { label: string; active: boolean; asc: boolean; onClick: () => void }) {
  return (
    <th className="px-3 py-3 font-medium">
      <button
        type="button"
        onClick={onClick}
        className={cx(
          "inline-flex items-center gap-1 text-[11px] uppercase tracking-[0.12em]",
          active ? "text-ink" : "text-muted",
        )}
      >
        {label}
        <span className={active ? "text-accent" : "text-[#c5cdd8]"} aria-hidden>
          {active ? (asc ? "↑" : "↓") : "↕"}
        </span>
      </button>
    </th>
  );
}

export function DashboardOverview({ state }: { state: State }) {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const [selectedMonth, setSelectedMonth] = useState(month);
  const [filter, setFilter] = useState<Filter>("all");
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortAsc, setSortAsc] = useState(true);
  const [menuId, setMenuId] = useState<string | null>(null);

  const monthLabel = now.toLocaleDateString("en-GB", { month: "long", year: "numeric" });

  const summary = useMemo(() => {
    const start = Date.UTC(year, month, 1);
    const end = Date.UTC(year, month + 1, 1);
    const delta = new Map<string, number>();
    for (const movement of state.movements) {
      const time = new Date(movement.at).getTime();
      if (time < start || time >= end) continue;
      delta.set(movement.productId, (delta.get(movement.productId) ?? 0) + movement.quantity);
    }
    const current = { in: 0, low: 0, out: 0 };
    const previous = { in: 0, low: 0, out: 0 };
    let previousProducts = 0;
    for (const product of state.products) {
      const currentBand = bandOf(product);
      current[currentBand] += 1;
      if (new Date(product.createdAt).getTime() >= start) continue;
      previousProducts += 1;
      const priorAvailable = product.available - (delta.get(product.id) ?? 0);
      previous[bandOf({ available: priorAvailable, threshold: product.threshold })] += 1;
    }
    return {
      total: state.products.length,
      totalChange: changePercent(state.products.length, previousProducts),
      counts: current,
      changes: {
        in: changePercent(current.in, previous.in),
        low: changePercent(current.low, previous.low),
        out: changePercent(current.out, previous.out),
      },
    };
  }, [state.products, state.movements, year, month]);

  const flow = useMemo(() => {
    return MONTHS.map((label, index) => {
      const income = state.salesOrders
        .filter((order) => order.status !== "cancelled")
        .filter((order) => {
          const created = new Date(order.createdAt);
          return created.getFullYear() === year && created.getMonth() === index;
        })
        .reduce((sum, order) => sum + salesOrderTotal(order), 0);
      const expense = state.orders
        .filter((order) => order.status !== "cancelled")
        .filter((order) => {
          const created = new Date(order.createdAt);
          return created.getFullYear() === year && created.getMonth() === index;
        })
        .reduce((sum, order) => sum + orderValue(order), 0);
      return { label, income, expense };
    });
  }, [state.salesOrders, state.orders, year]);

  const rows = useMemo(() => {
    const list = state.products
      .map((product) => ({ product, band: bandOf(product) }))
      .filter((row) => filter === "all" || row.band === filter);
    const direction = sortAsc ? 1 : -1;
    list.sort((a, b) => {
      const left = sortValue(a.product, a.band, sortKey);
      const right = sortValue(b.product, b.band, sortKey);
      return left < right ? -direction : left > right ? direction : 0;
    });
    return list.slice(0, 4);
  }, [state.products, filter, sortKey, sortAsc]);

  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortAsc((value) => !value);
    else {
      setSortKey(key);
      setSortAsc(true);
    }
  }

  const seeAll =
    filter === "low"
      ? "/inventory?filter_by=Status.Low&per_page=25&sort_column=created_time&sort_order=D"
      : filter === "out"
        ? "/inventory?filter_by=Status.Out&per_page=25&sort_column=created_time&sort_order=D"
        : "/inventory?filter_by=Status.All&per_page=25&sort_column=created_time&sort_order=D";

  const tabs: { id: Filter; label: string; count: number }[] = [
    { id: "all", label: "All", count: summary.total },
    { id: "in", label: "In stock", count: summary.counts.in },
    { id: "low", label: "Low", count: summary.counts.low },
    { id: "out", label: "Out", count: summary.counts.out },
  ];

  const total = summary.total || 1;
  const pendingManager = state.requests.filter((r) => r.status === "pending_manager").length;
  const pendingAccounts = state.requests.filter((r) => r.status === "pending_accounts").length;
  const readyForPo = state.requests.filter((r) => r.status === "approved" && !r.orderId).length;
  const awaitingVerification = state.receipts.filter((r) => r.status === "awaiting_verification").length;
  const overdueOrders = state.orders.filter((o) => isOrderOverdue(o)).length;
  const failedAlerts = state.notifications.filter((n) => n.status === "failed").length;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-accent">{monthLabel}</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-ink">Overview</h1>
          <p className="mt-1 text-sm text-muted">
            {state.settings.warehouseName} · controlled stock monitoring, approvals &amp; verified receiving
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/approvals"
            className="inline-flex h-9 items-center gap-2 rounded-full bg-white px-3.5 text-xs font-medium text-ink shadow-sm ring-1 ring-black/5 hover:bg-[#f7f8fb]"
          >
            <span className="h-2 w-2 rounded-full bg-[#f5a524]" />
            Manager: {pendingManager}
          </Link>
          <Link
            href="/approvals"
            className="inline-flex h-9 items-center gap-2 rounded-full bg-white px-3.5 text-xs font-medium text-ink shadow-sm ring-1 ring-black/5 hover:bg-[#f7f8fb]"
          >
            <span className="h-2 w-2 rounded-full bg-[#408dfb]" />
            Accounts: {pendingAccounts}
          </Link>
          <Link
            href="/purchase-orders/new"
            className="inline-flex h-9 items-center gap-2 rounded-full bg-white px-3.5 text-xs font-medium text-ink shadow-sm ring-1 ring-black/5 hover:bg-[#f7f8fb]"
          >
            <span className="h-2 w-2 rounded-full bg-[#34c38f]" />
            Ready for PO: {readyForPo}
          </Link>
          <Link
            href="/receiving?filter_by=Status.AwaitingVerification"
            className="inline-flex h-9 items-center gap-2 rounded-full bg-white px-3.5 text-xs font-medium text-ink shadow-sm ring-1 ring-black/5 hover:bg-[#f7f8fb]"
          >
            <span className="h-2 w-2 rounded-full bg-[#7c5cf0]" />
            To verify: {awaitingVerification}
          </Link>
          {overdueOrders > 0 ? (
            <Link
              href="/purchase-orders"
              className="inline-flex h-9 items-center gap-2 rounded-full bg-[#fdecec] px-3.5 text-xs font-medium text-bad"
            >
              Overdue POs: {overdueOrders}
            </Link>
          ) : null}
          {failedAlerts > 0 ? (
            <Link
              href="/notifications"
              className="inline-flex h-9 items-center gap-2 rounded-full bg-[#fff4e0] px-3.5 text-xs font-medium text-[#b86e00]"
            >
              Failed alerts: {failedAlerts}
            </Link>
          ) : null}
        </div>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total products"
          value={summary.total}
          change={summary.totalChange}
          href={seeAll}
          share={1}
          caption="Full catalog"
          color="#408dfb"
          dark
        />
        <StatCard
          label="In stock"
          value={summary.counts.in}
          change={summary.changes.in}
          href="/inventory?filter_by=Status.All&per_page=25&sort_column=created_time&sort_order=D"
          share={summary.counts.in / total}
          caption="Above threshold"
          color={BAND_COLOR.in}
        />
        <StatCard
          label="Low stock"
          value={summary.counts.low}
          change={summary.changes.low}
          href="/inventory?filter_by=Status.Low&per_page=25&sort_column=created_time&sort_order=D"
          share={summary.counts.low / total}
          caption="Needs a purchase request"
          color={BAND_COLOR.low}
        />
        <StatCard
          label="Out of stock"
          value={summary.counts.out}
          change={summary.changes.out}
          href="/inventory?filter_by=Status.Out&per_page=25&sort_column=created_time&sort_order=D"
          share={summary.counts.out / total}
          caption="Nothing on the shelf"
          color={BAND_COLOR.out}
        />
      </div>

      <div className="grid items-stretch gap-4 xl:grid-cols-[1.7fr_1fr]">
        <CashFlow
          months={flow}
          selected={Math.min(selectedMonth, 11)}
          todayIndex={month}
          onSelect={setSelectedMonth}
        />
        <StockHealth counts={summary.counts} />
      </div>

      <section className={cx(CARD, "p-6")}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-ink">Product inventory</h2>
            <p className="mt-1 text-sm text-muted">
              Showing {rows.length} of {formatNumber(summary.total)} products
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full bg-[#f1f3f8] p-1" role="tablist" aria-label="Filter by stock status">
              {tabs.map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilter(tab.id)}
                    className={cx(
                      "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition",
                      active ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink",
                    )}
                  >
                    {tab.label}
                    <span className="tabular-nums text-[11px] text-muted">{formatNumber(tab.count)}</span>
                  </button>
                );
              })}
            </div>
            <Link
              href={seeAll}
              className="inline-flex h-8 items-center rounded-full bg-[#141a33] px-4 text-xs font-medium text-white transition hover:bg-[#2a3358]"
            >
              View all
            </Link>
          </div>
        </div>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead>
              <tr className="border-b border-[#f0f2f7]">
                <SortHead label="Name" active={sortKey === "name"} asc={sortAsc} onClick={() => toggleSort("name")} />
                <SortHead label="SKU" active={sortKey === "sku"} asc={sortAsc} onClick={() => toggleSort("sku")} />
                <SortHead label="Category" active={sortKey === "category"} asc={sortAsc} onClick={() => toggleSort("category")} />
                <SortHead label="Location" active={sortKey === "location"} asc={sortAsc} onClick={() => toggleSort("location")} />
                <SortHead label="Units" active={sortKey === "units"} asc={sortAsc} onClick={() => toggleSort("units")} />
                <SortHead label="Status" active={sortKey === "status"} asc={sortAsc} onClick={() => toggleSort("status")} />
                <th className="px-3 py-3 text-[11px] font-medium uppercase tracking-[0.12em] text-muted">Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-10 text-center text-sm text-muted">
                    No products in this status.
                  </td>
                </tr>
              ) : (
                rows.map(({ product, band }) => (
                  <tr key={product.id} className="border-b border-[#f5f6fa] last:border-b-0 hover:bg-[#fafbfd]">
                    <td className="px-3 py-3.5">
                      <Link href={`/inventory/${product.id}`} className="flex items-center gap-3">
                        <span
                          className={cx(
                            "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-semibold text-white",
                            MARK[product.category] ?? "bg-ink",
                          )}
                          aria-hidden
                        >
                          {initials(product.name)}
                        </span>
                        <span className="font-medium text-ink">{product.name}</span>
                      </Link>
                    </td>
                    <td className="px-3 py-3.5 font-mono text-xs text-muted">{product.sku}</td>
                    <td className="px-3 py-3.5 text-[#3d465c]">{product.category}</td>
                    <td className="px-3 py-3.5 text-[#3d465c]">{product.location}</td>
                    <td className="px-3 py-3.5 tabular-nums font-medium text-ink">{formatNumber(product.available)}</td>
                    <td className="px-3 py-3.5">
                      <StatusPill band={band} />
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="relative flex items-center gap-1 text-[#98a2b3]">
                        <Link
                          href={`/inventory/${product.id}`}
                          aria-label={`Edit ${product.name}`}
                          className="rounded-lg p-1.5 hover:bg-[#f1f3f8] hover:text-ink"
                        >
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden>
                            <path d="M4 20h4l10-10-4-4L4 16v4z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
                            <path d="M12 6l4 4" stroke="currentColor" strokeWidth="1.6" />
                          </svg>
                        </Link>
                        <button
                          type="button"
                          aria-label={`More actions for ${product.name}`}
                          onClick={() => setMenuId((current) => (current === product.id ? null : product.id))}
                          className="rounded-lg p-1.5 hover:bg-[#f1f3f8] hover:text-ink"
                        >
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                            <circle cx="6" cy="12" r="1.4" />
                            <circle cx="12" cy="12" r="1.4" />
                            <circle cx="18" cy="12" r="1.4" />
                          </svg>
                        </button>
                        {menuId === product.id ? (
                          <Link
                            href={`/inventory/${product.id}`}
                            className="absolute right-0 top-8 z-20 whitespace-nowrap rounded-xl bg-white px-3 py-2 text-sm text-ink shadow-[0_12px_32px_-8px_rgba(20,26,51,0.25)] ring-1 ring-black/5"
                            onClick={() => setMenuId(null)}
                          >
                            View product
                          </Link>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className={cx(CARD, "p-6")}>
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-ink">Recent ERP activity</h2>
            <p className="mt-1 text-sm text-muted">Latest stock evaluations, approvals, POs and verified receipts</p>
          </div>
          <Link href="/notifications" className="text-xs font-medium text-accent hover:underline">
            Alerts &amp; full history
          </Link>
        </div>
        <ul className="mt-4 divide-y divide-[#f2f4f8]">
          {state.activity.slice(0, 6).map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
              <div className="min-w-0">
                <p className="text-ink">{item.text}</p>
                <p className="text-xs text-muted">
                  {item.actor} · {formatWhen(item.at)}
                </p>
              </div>
              <Link href={item.href} className="shrink-0 text-xs font-medium text-accent hover:underline">
                Open
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function sortValue(product: Product, band: Band, key: SortKey) {
  if (key === "name") return product.name.toLowerCase();
  if (key === "sku") return product.sku.toLowerCase();
  if (key === "category") return product.category.toLowerCase();
  if (key === "location") return product.location.toLowerCase();
  if (key === "units") return product.available;
  return STATUS_LABEL[band];
}
