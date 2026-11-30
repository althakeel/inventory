"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatNumber } from "@/lib/format";
import type { Product, PurchaseOrder, Receipt, Supplier } from "@/lib/types";

type Period = "month" | "last" | "year";
type StockMode = "quantity" | "value";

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

const SOLD: Record<Period, Record<string, { sold: number; change: number }>> = {
  month: {
    "PRD-2": { sold: 72, change: 35.85 },
    "PRD-6": { sold: 66, change: 37.5 },
    "PRD-7": { sold: 40, change: 25 },
    "PRD-10": { sold: 39, change: -23.53 },
    "PRD-8": { sold: 30, change: 0 },
    "PRD-1": { sold: 28, change: 12.4 },
    "PRD-11": { sold: 24, change: 8.1 },
    "PRD-5": { sold: 18, change: -4.2 },
    "PRD-12": { sold: 14, change: 6.5 },
    "PRD-4": { sold: 11, change: -11 },
    "PRD-9": { sold: 9, change: 3.2 },
    "PRD-3": { sold: 4, change: -40 },
  },
  last: {
    "PRD-11": { sold: 54, change: 18.2 },
    "PRD-1": { sold: 41, change: 9.4 },
    "PRD-5": { sold: 37, change: -6.1 },
    "PRD-7": { sold: 29, change: 14 },
    "PRD-2": { sold: 22, change: -8.4 },
    "PRD-12": { sold: 19, change: 4.6 },
    "PRD-6": { sold: 16, change: 2.1 },
    "PRD-9": { sold: 12, change: 0 },
    "PRD-4": { sold: 8, change: -15 },
    "PRD-10": { sold: 7, change: 11 },
    "PRD-8": { sold: 5, change: -2 },
    "PRD-3": { sold: 2, change: 0 },
  },
  year: {
    "PRD-2": { sold: 640, change: 22.1 },
    "PRD-11": { sold: 510, change: 16.4 },
    "PRD-1": { sold: 470, change: 11 },
    "PRD-7": { sold: 390, change: 8.6 },
    "PRD-6": { sold: 360, change: -3.4 },
    "PRD-5": { sold: 340, change: 5.2 },
    "PRD-12": { sold: 210, change: 9.8 },
    "PRD-10": { sold: 180, change: -12.6 },
    "PRD-9": { sold: 96, change: 1.4 },
    "PRD-4": { sold: 88, change: 0 },
    "PRD-8": { sold: 74, change: 6 },
    "PRD-3": { sold: 40, change: -18 },
  },
};

function priceOf(product: Product) {
  return PRICE[product.id] ?? 25;
}

function saleOf(product: Product, period: Period) {
  return SOLD[period][product.id] ?? { sold: 0, change: 0 };
}

function aed(value: number) {
  return `AED${value.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function PeriodSelect({
  value,
  onChange,
  prefix,
}: {
  value: Period;
  onChange: (value: Period) => void;
  prefix?: string;
}) {
  return (
    <label className="flex shrink-0 items-center gap-1 whitespace-nowrap text-xs text-[#667085]">
      {prefix ? <span>{prefix}</span> : null}
      <select
        value={value}
        onChange={(event) => onChange(event.target.value as Period)}
        className="bg-transparent text-xs text-[#667085] outline-none"
        aria-label={prefix ? `${prefix} period` : "Period"}
      >
        <option value="month">This Month</option>
        <option value="last">Last Month</option>
        <option value="year">This Year</option>
      </select>
    </label>
  );
}

function ImageMark() {
  return (
    <div className="flex h-[104px] items-center justify-center rounded-lg bg-[#f4f6fb] text-[#c5cdd8]">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
        <rect x="3" y="4" width="18" height="16" rx="2" stroke="currentColor" strokeWidth="1.6" />
        <circle cx="9" cy="10" r="1.4" fill="currentColor" />
        <path d="M7 16l3.2-3.2a1 1 0 0 1 1.4 0L14 15l1.2-1.2a1 1 0 0 1 1.4 0L20 17" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    </div>
  );
}

function Change({ value }: { value: number }) {
  if (value === 0) return <p className="text-xs text-[#98a2b3]">0.00%</p>;
  const up = value > 0;
  return (
    <p className={`flex items-center gap-1 text-xs font-medium ${up ? "text-[#12b76a]" : "text-[#f04438]"}`}>
      <span className="text-[10px]">{up ? "▲" : "▼"}</span>
      {Math.abs(value).toFixed(2)}%
    </p>
  );
}

function Card({
  title,
  period,
  onPeriod,
  prefix,
  children,
  className,
}: {
  title: string;
  period: Period;
  onPeriod: (value: Period) => void;
  prefix?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`flex flex-col rounded-xl border border-[#e7ecf3] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)] ${className ?? ""}`}>
      <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-[#eef2f6] px-4">
        <h2 className="truncate text-sm font-semibold text-ink">{title}</h2>
        <PeriodSelect value={period} onChange={onPeriod} prefix={prefix} />
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

function ModeSwitch({ value, onChange }: { value: StockMode; onChange: (value: StockMode) => void }) {
  return (
    <div className="mb-4 flex gap-2">
      {(
        [
          ["quantity", "By Quantity"],
          ["value", "By Value"],
        ] as const
      ).map(([mode, label]) => (
        <button
          key={mode}
          type="button"
          onClick={() => onChange(mode)}
          className={
            value === mode
              ? "rounded-full bg-[#2f80ed] px-3 py-1 text-xs font-medium text-white"
              : "rounded-full border border-[#e4e8f0] bg-white px-3 py-1 text-xs text-[#667085]"
          }
        >
          {label}
        </button>
      ))}
    </div>
  );
}

const MONTH_SALES = [52, 46, 38, 34, 66, 43, 42, 44, 39, 38, 34, 49, 6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const LAST_SALES = [18, 22, 28, 24, 31, 36, 29, 33, 41, 27, 22, 19, 24, 30, 26, 21, 17, 23, 28, 16, 12, 15, 19, 11, 9, 14, 8, 6, 4, 3];
const RECEIVED = [4, 6, 5, 8, 7, 9, 6, 12, 8, 5, 7, 10, 3, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

function monthPoints(period: Period, quantities: number[], unitValue: number) {
  if (period === "year") {
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const totals = [420, 380, 510, 460, 590, 540, 610, 480, 530, 570, quantities.reduce((sum, value) => sum + value, 0), 0];
    return months.map((label, index) => ({
      label,
      quantity: totals[index],
      value: totals[index] * unitValue,
    }));
  }
  const source = period === "last" ? LAST_SALES : quantities;
  return source.map((quantity, index) => ({
    label: `${String(index + 1).padStart(2, "0")}\n${period === "last" ? "Oct" : "Nov"}`,
    quantity,
    value: quantity * unitValue,
    showLabel: index % 2 === 0,
  }));
}

function chartPath(points: { x: number; y: number }[]) {
  if (points.length === 0) return "";
  let path = `M ${points[0].x} ${points[0].y}`;
  for (let index = 0; index < points.length - 1; index += 1) {
    const previous = points[index - 1] ?? points[index];
    const current = points[index];
    const next = points[index + 1];
    const after = points[index + 2] ?? next;
    const control1x = current.x + (next.x - previous.x) / 6;
    const control1y = current.y + (next.y - previous.y) / 6;
    const control2x = next.x - (after.x - current.x) / 6;
    const control2y = next.y - (after.y - current.y) / 6;
    path += ` C ${control1x} ${control1y}, ${control2x} ${control2y}, ${next.x} ${next.y}`;
  }
  return path;
}

function AreaChart({
  points,
  mode,
  height = 200,
}: {
  points: { label: string; quantity: number; value: number; showLabel?: boolean }[];
  mode: StockMode;
  height?: number;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);

  useEffect(() => {
    const node = frame.current;
    if (!node) return;
    const measure = () => {
      const next = Math.round(node.clientWidth);
      if (next > 0) setWidth((current) => (current === next ? current : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const padLeft = 36;
  const padRight = 14;
  const padTop = 6;
  const padBottom = 34;
  const values = points.map((point) => (mode === "quantity" ? point.quantity : point.value));
  const rawMax = Math.max(...values, 1);
  const step =
    mode === "value"
      ? rawMax > 50000
        ? 10000
        : rawMax > 20000
          ? 5000
          : rawMax > 8000
            ? 2000
            : 1000
      : rawMax > 400
        ? 100
        : rawMax > 200
          ? 50
          : rawMax > 80
            ? 20
            : rawMax > 30
              ? 10
              : 5;
  const yMax = Math.max(step, Math.ceil(rawMax / step) * step);
  const innerWidth = width - padLeft - padRight;
  const innerHeight = height - padTop - padBottom;
  const axisY = padTop + innerHeight;
  const coords = values.map((value, index) => ({
    x: padLeft + (points.length === 1 ? innerWidth / 2 : (index / (points.length - 1)) * innerWidth),
    y: axisY - (value / yMax) * innerHeight,
  }));
  const line = chartPath(coords);
  const area = `${line} L ${coords[coords.length - 1]?.x ?? padLeft} ${axisY} L ${coords[0]?.x ?? padLeft} ${axisY} Z`;
  const ticks = Array.from({ length: Math.round(yMax / step) + 1 }, (_, index) => index * step);
  if (ticks.length > 2 && rawMax < yMax) ticks.pop();

  return (
    <div ref={frame} className="w-full">
      <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} className="block" role="img">
        {ticks.map((tick) => {
          const y = axisY - (tick / yMax) * innerHeight;
          return (
            <g key={tick}>
              <line x1={padLeft} x2={width - padRight} y1={y} y2={y} stroke="#e7edf4" strokeDasharray="3 4" />
              <text x={padLeft - 10} y={y} textAnchor="end" dominantBaseline="middle" fill="#98a2b3" fontSize="11">
                {mode === "value" && tick >= 1000 ? `${Math.round(tick / 1000)}k` : formatNumber(tick)}
              </text>
            </g>
          );
        })}
        <path d={area} fill="#d9ebff" />
        <path d={line} fill="none" stroke="#7eb6ef" strokeWidth="2" />
        {points.map((point, index) => {
          if (point.showLabel === false) return null;
          const [day, month] = point.label.split("\n");
          const x = coords[index]?.x ?? padLeft;
          return (
            <g key={point.label + index}>
              <text x={x} y={axisY + 13} textAnchor="middle" fill="#98a2b3" fontSize="10">
                {day}
              </text>
              {month ? (
                <text x={x} y={axisY + 24} textAnchor="middle" fill="#98a2b3" fontSize="10">
                  {month}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function inPeriod(iso: string, period: Period) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return false;
  if (period === "year") return date.getUTCFullYear() === 2026;
  const month = period === "last" ? 9 : 10;
  return date.getUTCFullYear() === 2026 && date.getUTCMonth() === month;
}

export function DashboardInsights({
  products,
  suppliers,
  orders,
  receipts,
}: {
  products: Product[];
  suppliers: Supplier[];
  orders: PurchaseOrder[];
  receipts: Receipt[];
}) {
  const [sellingPeriod, setSellingPeriod] = useState<Period>("month");
  const [stockPeriod, setStockPeriod] = useState<Period>("month");
  const [salesPeriod, setSalesPeriod] = useState<Period>("month");
  const [stockMode, setStockMode] = useState<StockMode>("quantity");
  const [orderPeriod, setOrderPeriod] = useState<Period>("month");
  const [orderMode, setOrderMode] = useState<StockMode>("quantity");
  const [vendorPeriod, setVendorPeriod] = useState<Period>("month");
  const [vendorMode, setVendorMode] = useState<StockMode>("quantity");
  const [receivePeriod, setReceivePeriod] = useState<Period>("month");

  const sellers = useMemo(() => {
    return products
      .map((product) => ({ product, ...saleOf(product, sellingPeriod) }))
      .sort((a, b) => b.sold - a.sold)
      .slice(0, 5);
  }, [products, sellingPeriod]);

  const stocked = useMemo(() => {
    const factor = stockPeriod === "last" ? 0.86 : stockPeriod === "year" ? 1 : 1;
    return products
      .map((product) => {
        const quantity = Math.max(0, Math.round(product.available * factor));
        return { product, quantity, value: quantity * priceOf(product) };
      })
      .sort((a, b) => (stockMode === "quantity" ? b.quantity - a.quantity : b.value - a.value))
      .slice(0, 5);
  }, [products, stockMode, stockPeriod]);

  const channel = useMemo(() => {
    const total = products.reduce((sum, product) => sum + saleOf(product, salesPeriod).sold * priceOf(product), 0);
    return { total, direct: total };
  }, [products, salesPeriod]);

  const orderPoints = useMemo(() => monthPoints(orderPeriod, MONTH_SALES, 86), [orderPeriod]);
  const receivePoints = useMemo(() => monthPoints(receivePeriod, RECEIVED, 42), [receivePeriod]);
  const vendors = useMemo(() => {
    const totals = new Map<string, { quantity: number; value: number }>();
    for (const order of orders) {
      if (order.status === "cancelled" || !inPeriod(order.createdAt, vendorPeriod)) continue;
      const current = totals.get(order.supplierId) ?? { quantity: 0, value: 0 };
      for (const line of order.lines) {
        current.quantity += line.quantity;
        current.value += line.quantity * line.unitPrice;
      }
      totals.set(order.supplierId, current);
    }
    return [...totals.entries()]
      .map(([id, total]) => ({ supplier: suppliers.find((item) => item.id === id), ...total }))
      .filter((item): item is { supplier: Supplier; quantity: number; value: number } => Boolean(item.supplier))
      .sort((a, b) => (vendorMode === "quantity" ? b.quantity - a.quantity : b.value - a.value));
  }, [orders, suppliers, vendorPeriod, vendorMode]);

  return (
    <div className="mt-4 space-y-4">
      <Card title="Top Selling Items" period={sellingPeriod} onPeriod={setSellingPeriod}>
        <div className="grid grid-cols-2 items-stretch gap-3 sm:grid-cols-3 xl:grid-cols-5">
          {sellers.map(({ product, sold, change }) => (
            <Link
              key={product.id}
              href={`/inventory/${product.id}`}
              className="flex min-w-0 flex-col rounded-lg border border-[#e8edf4] p-3 transition hover:border-[#c5d7f5]"
            >
              <ImageMark />
              <p className="mt-3 truncate text-sm text-ink">{product.name}</p>
              <p className="mt-1 text-sm font-semibold text-ink">
                {formatNumber(sold)} {product.unit}
              </p>
              <div className="mt-1">
                <Change value={change} />
              </div>
            </Link>
          ))}
        </div>
      </Card>

      <div className="grid items-stretch gap-4 xl:grid-cols-2">
        <Card title="Top Stocked Items" period={stockPeriod} onPeriod={setStockPeriod} prefix="As of:" className="h-full">
          <div className="mb-4 flex gap-2">
            <button
              type="button"
              onClick={() => setStockMode("quantity")}
              className={
                stockMode === "quantity"
                  ? "rounded-full bg-[#2f80ed] px-3 py-1 text-xs font-medium text-white"
                  : "rounded-full border border-[#e4e8f0] bg-white px-3 py-1 text-xs text-[#667085]"
              }
            >
              By Quantity
            </button>
            <button
              type="button"
              onClick={() => setStockMode("value")}
              className={
                stockMode === "value"
                  ? "rounded-full bg-[#2f80ed] px-3 py-1 text-xs font-medium text-white"
                  : "rounded-full border border-[#e4e8f0] bg-white px-3 py-1 text-xs text-[#667085]"
              }
            >
              By Value
            </button>
          </div>
          <ul>
            {stocked.map(({ product, quantity, value }) => (
              <li key={product.id} className="grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-3 border-t border-[#eef2f6] py-3 first:border-t-0">
                <div className="flex h-10 w-10 items-center justify-center rounded-md bg-[#f4f6fb] text-[#c5cdd8]">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
                    <rect x="3" y="4" width="18" height="16" rx="2" stroke="currentColor" strokeWidth="1.6" />
                    <circle cx="9" cy="10" r="1.3" fill="currentColor" />
                    <path d="M7 16l3.2-3.2a1 1 0 0 1 1.4 0L14 15" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                  </svg>
                </div>
                <div className="min-w-0">
                  <Link href={`/inventory/${product.id}`} className="line-clamp-2 text-sm font-medium text-[#2f80ed] hover:underline">
                    {product.name}
                  </Link>
                  <p className="truncate text-xs text-[#98a2b3]">SKU: {product.sku}</p>
                </div>
                <p className="w-28 text-right text-sm font-medium tabular-nums text-ink">
                  {stockMode === "quantity" ? formatNumber(quantity) : aed(value)}
                </p>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Sales By Channel" period={salesPeriod} onPeriod={setSalesPeriod} className="h-full">
          <p className="text-xs text-[#667085]">Total Sales</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight text-ink">{aed(channel.total)}</p>
          <div className="mt-4 h-2 overflow-hidden rounded-sm bg-[#e8eef8]">
            <div className="h-full rounded-sm bg-[#2f80ed]" style={{ width: channel.total > 0 ? "100%" : "0%" }} />
          </div>
          <div className="mt-4 grid grid-cols-[auto_auto_minmax(0,1fr)_auto] items-center gap-2 text-sm">
            <span className="h-4 w-1 rounded-sm bg-[#2f80ed]" aria-hidden />
            <span className="text-[#f04438]" aria-hidden>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                <path d="M7 3h7l5 5v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" stroke="currentColor" strokeWidth="1.6" />
                <path d="M14 3v5h5M9 13h6M9 17h6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </span>
            <span className="truncate text-ink">Direct Sales</span>
            <span className="text-right font-medium tabular-nums">{aed(channel.direct)}</span>
          </div>
        </Card>
      </div>

      <Card title="Sales Order Summary" period={orderPeriod} onPeriod={setOrderPeriod}>
        <ModeSwitch value={orderMode} onChange={setOrderMode} />
        <AreaChart points={orderPoints} mode={orderMode} height={200} />
      </Card>

      <div className="grid items-stretch gap-4 xl:grid-cols-2">
        <Card title="Top Vendors" period={vendorPeriod} onPeriod={setVendorPeriod}>
          <ModeSwitch value={vendorMode} onChange={setVendorMode} />
          {vendors.length === 0 ? (
            <p className="text-sm text-muted">No vendor purchases in this period.</p>
          ) : (
            <ul>
              {vendors.map((vendor) => (
                <li key={vendor.supplier.id} className="flex items-center justify-between gap-3 border-t border-[#eef2f6] py-3 first:border-t-0">
                  <Link href="/suppliers" className="text-sm font-medium text-[#2f80ed] hover:underline">
                    {vendor.supplier.name}
                  </Link>
                  <span className="text-sm font-medium tabular-nums">
                    {vendorMode === "quantity" ? formatNumber(vendor.quantity) : aed(vendor.value)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Receive History" period={receivePeriod} onPeriod={setReceivePeriod}>
          <AreaChart points={receivePoints} mode="quantity" height={150} />
        </Card>
      </div>
    </div>
  );
}
