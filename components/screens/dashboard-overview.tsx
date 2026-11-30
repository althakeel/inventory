"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatMoney, formatNumber } from "@/lib/format";
import { stockLevel } from "@/lib/model";
import type { Product, PurchaseOrder, State } from "@/lib/types";

type Band = "in" | "low" | "out";
type SortKey = "name" | "sku" | "category" | "location" | "units" | "status";

const PRICE: Record<string, number> = {
  "PRD-1": 28,
  "PRD-2": 35,
  "PRD-3": 89,
  "PRD-4": 64,
  "PRD-5": 22,
  "PRD-6": 48,
  "PRD-7": 120,
  "PRD-8": 18,
  "PRD-9": 85,
  "PRD-10": 55,
  "PRD-11": 14,
  "PRD-12": 42,
};

const SOLD_THIS_MONTH: Record<string, number> = {
  "PRD-1": 28,
  "PRD-2": 72,
  "PRD-3": 4,
  "PRD-4": 11,
  "PRD-5": 18,
  "PRD-6": 66,
  "PRD-7": 40,
  "PRD-8": 30,
  "PRD-9": 9,
  "PRD-10": 39,
  "PRD-11": 24,
  "PRD-12": 14,
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const SEASON = [0.72, 0.64, 0.84, 0.7, 0.95, 0.88, 0.55, 0.78, 0.9, 0.86, 1, 0];

const STATUS_LABEL: Record<Band, string> = {
  in: "In Stock",
  low: "Low Stock",
  out: "Out of stock",
};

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

function Change({ value }: { value: number }) {
  const tone = value > 0 ? "text-[#2fbe6a]" : value < 0 ? "text-[#ef5b5b]" : "text-[#98a2b3]";
  const label = `${value > 0 ? "+" : ""}${value.toFixed(1)}%`;
  return <span className={`text-xs font-medium ${tone}`}>{label}</span>;
}

function StatCard({
  label,
  value,
  change,
  href,
}: {
  label: string;
  value: number;
  change: number;
  href: string;
}) {
  return (
    <Link href={href} className="rounded-[20px] border border-[#eef1f6] bg-white px-5 py-4 shadow-[0_8px_24px_rgba(16,24,40,0.04)] transition hover:border-[#d9dee8]">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-[#8b93a7]">{label}</p>
        <Change value={change} />
      </div>
      <p className="mt-3 text-[1.7rem] font-semibold leading-none tracking-tight text-[#1b2333] tabular-nums">{formatNumber(value)}</p>
    </Link>
  );
}

function CashFlow({
  months,
  selected,
  onSelect,
}: {
  months: { label: string; income: number; expense: number }[];
  selected: number;
  onSelect: (index: number) => void;
}) {
  const width = 640;
  const height = 220;
  const padBottom = 28;
  const padTop = 12;
  const peak = Math.max(...months.map((month) => month.income + month.expense), 1);
  const inner = height - padTop - padBottom;
  const slot = width / months.length;
  const current = months[selected];

  return (
    <section className="rounded-[20px] border border-[#eef1f6] bg-white p-5 shadow-[0_8px_24px_rgba(16,24,40,0.04)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-[#1b2333]">Cash Flow</h2>
        <div className="flex items-center gap-4 text-xs text-[#8b93a7]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#ff8f86]" />
            Expenses
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#8d7cf6]" />
            Income
          </span>
          <label className="sr-only" htmlFor="cash-month">
            Month
          </label>
          <select
            id="cash-month"
            value={selected}
            onChange={(event) => onSelect(Number(event.target.value))}
            className="rounded-lg border border-[#e6e9f0] bg-white px-2 py-1 text-xs text-[#667085] outline-none"
          >
            {months.map((month, index) => (
              <option key={month.label} value={index}>
                {month.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="relative mt-4">
        <svg viewBox={`0 0 ${width} ${height}`} className="block h-auto w-full" role="img" aria-label="Monthly income and expenses">
          <defs>
            <pattern id="bar-stripes" width="4" height="4" patternUnits="userSpaceOnUse">
              <rect width="4" height="4" fill="#e7eaf1" />
              <rect width="1.4" height="4" fill="#f7f8fb" />
            </pattern>
          </defs>
          {months.map((month, index) => {
            const total = month.income + month.expense;
            const barHeight = Math.max((total / peak) * inner, total > 0 ? 4 : 2);
            const x = index * slot + (slot - 18) / 2;
            const y = padTop + inner - barHeight;
            const active = index === selected;
            const expenseHeight = total > 0 ? (month.expense / total) * barHeight : 0;
            const incomeHeight = barHeight - expenseHeight;
            return (
              <g key={month.label} onClick={() => onSelect(index)} className="cursor-pointer">
                {active ? (
                  <>
                    <rect x={x} y={y + expenseHeight} width="18" height={Math.max(incomeHeight, 0)} rx="5" fill="#8d7cf6" />
                    {expenseHeight > 0 ? <rect x={x} y={y} width="18" height={expenseHeight + 4} rx="5" fill="#ff8f86" /> : null}
                  </>
                ) : (
                  <rect x={x} y={y} width="18" height={barHeight} rx="5" fill="url(#bar-stripes)" />
                )}
                <text
                  x={x + 9}
                  y={height - 8}
                  textAnchor="middle"
                  fill={active ? "#1b2333" : "#98a2b3"}
                  fontSize="11"
                  fontWeight={active ? 600 : 400}
                >
                  {month.label}
                </text>
              </g>
            );
          })}
        </svg>
        {current ? (
          <div
            className="pointer-events-none absolute z-10 w-max -translate-x-1/2 rounded-xl border border-[#eef1f6] bg-white px-3 py-2 text-xs shadow-[0_8px_24px_rgba(16,24,40,0.08)]"
            style={{
              left: `${((selected + 0.5) / months.length) * 100}%`,
              top: 8,
            }}
          >
            <p className="flex items-center gap-2 text-[#1b2333]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#8d7cf6]" />
              Income
              <span className="ml-2 font-medium tabular-nums">{formatMoney(current.income)}</span>
            </p>
            <p className="mt-1 flex items-center gap-2 text-[#1b2333]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#ff8f86]" />
              Expense
              <span className="ml-2 font-medium tabular-nums">{formatMoney(current.expense)}</span>
            </p>
          </div>
        ) : null}
      </div>
    </section>
  );
}

function Alerts({ counts }: { counts: Record<Band, number> }) {
  const total = counts.in + counts.low + counts.out;
  const segments: { band: Band; color: string; hatch?: boolean }[] = [
    { band: "in", color: "#3dce86" },
    { band: "low", color: "#ff8b82" },
    { band: "out", color: "#c5cbd6", hatch: true },
  ];
  const radius = 68;
  const circumference = 2 * Math.PI * radius;
  let consumed = 0;
  const arcs = segments.map((segment) => {
    const value = counts[segment.band];
    const fraction = total === 0 ? 0 : value / total;
    const length = fraction * circumference;
    const start = consumed;
    const arc = { ...segment, value, fraction, length, start };
    consumed += length;
    return arc;
  });

  return (
    <section className="rounded-[20px] border border-[#eef1f6] bg-white p-5 shadow-[0_8px_24px_rgba(16,24,40,0.04)]">
      <h2 className="text-base font-semibold text-[#1b2333]">Inventory Alerts</h2>
      <div className="mt-4 flex justify-center">
        <svg viewBox="0 0 200 200" className="h-52 w-52" role="img" aria-label="Share of products in stock, low, and out of stock">
          <defs>
            <pattern id="donut-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(40)">
              <rect width="6" height="6" fill="#d5dae3" />
              <line x1="0" y1="0" x2="0" y2="6" stroke="#f7f8fb" strokeWidth="3" />
            </pattern>
          </defs>
          <g transform="rotate(-90 100 100)">
            {arcs.map((arc) =>
              arc.length <= 0 ? null : (
                <circle
                  key={arc.band}
                  cx="100"
                  cy="100"
                  r={radius}
                  fill="none"
                  stroke={arc.hatch ? "url(#donut-hatch)" : arc.color}
                  strokeWidth="26"
                  strokeDasharray={`${Math.max(arc.length - 3, 0)} ${circumference}`}
                  strokeDashoffset={-arc.start}
                  strokeLinecap="butt"
                />
              ),
            )}
          </g>
          {arcs.map((arc) => {
            if (arc.fraction < 0.08) return null;
            const angle = -Math.PI / 2 + ((arc.start + arc.length / 2) / circumference) * Math.PI * 2;
            const x = 100 + Math.cos(angle) * radius;
            const y = 100 + Math.sin(angle) * radius;
            return (
              <text key={arc.band} x={x} y={y} textAnchor="middle" dominantBaseline="middle" fill={arc.band === "out" ? "#3d465c" : "#ffffff"} fontSize="11" fontWeight="600">
                {Math.round(arc.fraction * 100)}%
              </text>
            );
          })}
        </svg>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2 text-center">
        {(
          [
            ["in", "In Stock", "#3dce86"],
            ["low", "Low Stock", "#ff8b82"],
            ["out", "Out of Stock", "#b7bec9"],
          ] as const
        ).map(([band, label, color]) => (
          <div key={band}>
            <p className="flex items-center justify-center gap-1.5 text-xs text-[#8b93a7]">
              <span className="h-2 w-2 rounded-full" style={{ background: color }} />
              {label}
            </p>
            <p className="mt-1 text-sm font-semibold tabular-nums text-[#1b2333]">{formatNumber(counts[band])}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function StatusPill({ band }: { band: Band }) {
  const styles = {
    in: "border-[#b7ebc9] bg-[#f3fbf6] text-[#1f9d55]",
    low: "border-[#f8d7a8] bg-[#fff8ef] text-[#e0941a]",
    out: "border-[#f6c1c1] bg-[#fff5f5] text-[#e25555]",
  }[band];
  return <span className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-medium ${styles}`}>{STATUS_LABEL[band]}</span>;
}

export function DashboardOverview({ state }: { state: State }) {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const [selectedMonth, setSelectedMonth] = useState(month);
  const [filter, setFilter] = useState<"all" | Band>("all");
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortAsc, setSortAsc] = useState(true);
  const [filterOpen, setFilterOpen] = useState(false);
  const [menuId, setMenuId] = useState<string | null>(null);
  const filterRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function close(event: MouseEvent) {
      if (!filterRef.current?.contains(event.target as Node)) setFilterOpen(false);
    }
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, []);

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
    const november = state.products.reduce((sum, product) => sum + (SOLD_THIS_MONTH[product.id] ?? 0) * (PRICE[product.id] ?? 25), 0);
    return MONTHS.map((label, index) => {
      const income = index > month ? 0 : Math.round(november * SEASON[index]);
      const expense = state.orders
        .filter((order) => order.status !== "cancelled")
        .filter((order) => {
          const created = new Date(order.createdAt);
          return created.getFullYear() === year && created.getMonth() === index;
        })
        .reduce((sum, order) => sum + orderValue(order), 0);
      return { label, income, expense };
    });
  }, [state.products, state.orders, month, year]);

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

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Products" value={summary.total} change={summary.totalChange} href={seeAll} />
        <StatCard
          label="In Stock"
          value={summary.counts.in}
          change={summary.changes.in}
          href="/inventory?filter_by=Status.All&per_page=25&sort_column=created_time&sort_order=D"
        />
        <StatCard
          label="Low Stock"
          value={summary.counts.low}
          change={summary.changes.low}
          href="/inventory?filter_by=Status.Low&per_page=25&sort_column=created_time&sort_order=D"
        />
        <StatCard
          label="Out of Stock"
          value={summary.counts.out}
          change={summary.changes.out}
          href="/inventory?filter_by=Status.Out&per_page=25&sort_column=created_time&sort_order=D"
        />
      </div>

      <div className="grid items-stretch gap-4 xl:grid-cols-[1.7fr_1fr]">
        <CashFlow months={flow} selected={Math.min(selectedMonth, 11)} onSelect={setSelectedMonth} />
        <Alerts counts={summary.counts} />
      </div>

      <section className="rounded-[20px] border border-[#eef1f6] bg-white p-5 shadow-[0_8px_24px_rgba(16,24,40,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-[#1b2333]">Product Inventory</h2>
          <div className="flex items-center gap-2">
            <div className="relative" ref={filterRef}>
              <button
                type="button"
                onClick={() => setFilterOpen((open) => !open)}
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#e6e9f0] bg-white px-3 text-sm text-[#1b2333]"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
                  <path d="M4 6h16M7 12h10M10 18h4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
                Filter
              </button>
              {filterOpen ? (
                <div className="absolute right-0 z-20 mt-2 w-40 rounded-xl border border-[#eef1f6] bg-white p-1 shadow-[0_8px_24px_rgba(16,24,40,0.08)]">
                  {(
                    [
                      ["all", "All products"],
                      ["in", "In Stock"],
                      ["low", "Low Stock"],
                      ["out", "Out of stock"],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => {
                        setFilter(value);
                        setFilterOpen(false);
                      }}
                      className={`block w-full rounded-lg px-3 py-2 text-left text-sm ${filter === value ? "bg-[#f4f6fb] text-[#1b2333]" : "text-[#3d465c]"}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
            <Link href={seeAll} className="inline-flex h-9 items-center rounded-lg bg-[#f2f4f7] px-3 text-sm font-medium text-[#1b2333]">
              See All
            </Link>
          </div>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead>
              <tr className="text-xs text-[#98a2b3]">
                <SortHead label="Name" active={sortKey === "name"} asc={sortAsc} onClick={() => toggleSort("name")} />
                <SortHead label="SKU" active={sortKey === "sku"} asc={sortAsc} onClick={() => toggleSort("sku")} />
                <SortHead label="Category" active={sortKey === "category"} asc={sortAsc} onClick={() => toggleSort("category")} />
                <SortHead label="Location" active={sortKey === "location"} asc={sortAsc} onClick={() => toggleSort("location")} />
                <SortHead label="Units" active={sortKey === "units"} asc={sortAsc} onClick={() => toggleSort("units")} />
                <SortHead label="Status" active={sortKey === "status"} asc={sortAsc} onClick={() => toggleSort("status")} />
                <th className="px-3 py-3 font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-sm text-[#8b93a7]">
                    No products in this status.
                  </td>
                </tr>
              ) : (
                rows.map(({ product, band }) => (
                  <tr key={product.id} className="border-t border-[#f2f4f7]">
                    <td className="px-3 py-3">
                      <Link href={`/inventory/${product.id}`} className="flex items-center gap-3 font-medium text-[#1b2333]">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#f4f6fb] text-[#c5cdd8]">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
                            <rect x="3" y="4" width="18" height="16" rx="2" stroke="currentColor" strokeWidth="1.6" />
                            <circle cx="9" cy="10" r="1.3" fill="currentColor" />
                            <path d="M7 16l3.2-3.2a1 1 0 0 1 1.4 0L14 15" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                          </svg>
                        </span>
                        {product.name}
                      </Link>
                    </td>
                    <td className="px-3 py-3 text-[#3d465c]">{product.sku}</td>
                    <td className="px-3 py-3 text-[#3d465c]">{product.category}</td>
                    <td className="px-3 py-3 text-[#3d465c]">{product.location}</td>
                    <td className="px-3 py-3 tabular-nums text-[#1b2333]">{formatNumber(product.available)}</td>
                    <td className="px-3 py-3">
                      <StatusPill band={band} />
                    </td>
                    <td className="px-3 py-3">
                      <div className="relative flex items-center gap-1 text-[#98a2b3]">
                        <Link href={`/inventory/${product.id}`} aria-label={`Edit ${product.name}`} className="rounded-md p-1.5 hover:bg-[#f4f6fb] hover:text-[#1b2333]">
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden>
                            <path d="M4 20h4l10-10-4-4L4 16v4z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
                            <path d="M12 6l4 4" stroke="currentColor" strokeWidth="1.6" />
                          </svg>
                        </Link>
                        <button
                          type="button"
                          aria-label={`More actions for ${product.name}`}
                          onClick={() => setMenuId((current) => (current === product.id ? null : product.id))}
                          className="rounded-md p-1.5 hover:bg-[#f4f6fb] hover:text-[#1b2333]"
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
                            className="absolute right-0 top-8 z-20 whitespace-nowrap rounded-lg border border-[#eef1f6] bg-white px-3 py-2 text-sm text-[#1b2333] shadow-[0_8px_24px_rgba(16,24,40,0.08)]"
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

function SortHead({ label, active, asc, onClick }: { label: string; active: boolean; asc: boolean; onClick: () => void }) {
  return (
    <th className="px-3 py-3 font-medium">
      <button type="button" onClick={onClick} className="inline-flex items-center gap-1">
        {label}
        <span className={active ? "text-[#1b2333]" : "text-[#c5cdd8]"} aria-hidden>
          {active ? (asc ? "↑" : "↓") : "↕"}
        </span>
      </button>
    </th>
  );
}
