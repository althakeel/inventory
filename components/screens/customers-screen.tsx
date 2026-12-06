"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Badge, PageHeader, Panel, Td, Th, fieldClass } from "@/components/ui";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { useStore } from "@/lib/store";

interface CustomerRow {
  id: string;
  name: string;
  email: string;
  phone: string;
  isGuest: boolean;
  totalOrders: number;
  totalSpent: number;
  walletBalance: number;
  lastOrderAt: string | null;
}

export function CustomersScreen() {
  const { state } = useStore();
  const [rows, setRows] = useState<CustomerRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<"all" | "registered" | "repeat">("all");

  useEffect(() => {
    let active = true;
    fetch("/api/customers")
      .then((r) => r.json())
      .then((json: { customers?: CustomerRow[]; total?: number }) => {
        if (!active) return;
        setRows(json.customers ?? []);
        setTotal(json.total ?? 0);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [state?.salesOrders.length]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((c) => {
      if (tab === "registered" && c.isGuest) return false;
      if (tab === "repeat" && c.totalOrders < 2) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
      );
    });
  }, [rows, query, tab]);

  const totalSpentAll = rows.reduce((s, c) => s + c.totalSpent, 0);
  const repeatCount = rows.filter((c) => c.totalOrders >= 2).length;
  const walletTotal = rows.reduce((s, c) => s + c.walletBalance, 0);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Zoho CRM · Customers"
        title="Customers"
        description="Unified customer directory synced from store1920.com orders and accounts, with spend and wallet balances."
        actions={
          <Link
            href="/sales-orders"
            className="inline-flex h-8 items-center rounded-md border border-line bg-white px-3 text-xs font-medium text-ink hover:bg-[#f5f8fc]"
          >
            Sync more from store1920.com
          </Link>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Total customers", value: formatNumber(total), hint: `Showing top ${rows.length}` },
          { label: "Repeat buyers (2+)", value: formatNumber(repeatCount), hint: "Returning customers" },
          { label: "Lifetime spend", value: formatMoney(totalSpentAll), hint: "Across synced orders" },
          { label: "Wallet balances", value: formatMoney(walletTotal), hint: "Store credit held" },
        ].map((card) => (
          <div key={card.label} className="rounded-2xl border border-line bg-white p-4">
            <p className="text-xs text-muted">{card.label}</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-ink">{card.value}</p>
            <p className="mt-1 text-xs text-muted">{card.hint}</p>
          </div>
        ))}
      </div>

      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["all", "All customers"],
                ["registered", "Registered"],
                ["repeat", "Repeat buyers"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  tab === id ? "bg-[#141a33] text-white" : "bg-[#f3f5f9] text-muted hover:text-ink"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, email, or phone"
            className={`${fieldClass} w-64`}
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-[13px]">
            <thead className="bg-[#f7f8fb] text-[11px] uppercase tracking-wide text-muted">
              <tr>
                <Th>Customer</Th>
                <Th>Contact</Th>
                <Th>Type</Th>
                <Th>Orders</Th>
                <Th>Total Spent</Th>
                <Th>Wallet</Th>
                <Th>Last Order</Th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <Td colSpan={7} className="py-8 text-center text-muted">
                    Loading customers…
                  </Td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <Td colSpan={7} className="py-8 text-center text-muted">
                    No customers match this search.
                  </Td>
                </tr>
              ) : (
                filtered.slice(0, 100).map((c) => (
                  <tr key={c.id} className="border-t border-line hover:bg-[#f5f9ff]">
                    <Td className="font-medium text-ink">{c.name}</Td>
                    <Td>
                      <p className="text-xs text-ink">{c.email || "—"}</p>
                      {c.phone ? <p className="text-[11px] text-muted">{c.phone}</p> : null}
                    </Td>
                    <Td>
                      <Badge tone={c.isGuest ? "neutral" : "info"}>{c.isGuest ? "Guest" : "Registered"}</Badge>
                    </Td>
                    <Td className="tabular-nums font-medium">{c.totalOrders}</Td>
                    <Td className="tabular-nums font-semibold">{formatMoney(c.totalSpent)}</Td>
                    <Td className="tabular-nums text-muted">{formatMoney(c.walletBalance)}</Td>
                    <Td className="text-xs text-muted">{c.lastOrderAt ? formatDate(c.lastOrderAt) : "—"}</Td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
