import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { readDb } from "@/lib/server/db";

export interface CustomerSummary {
  id: string;
  name: string;
  email: string;
  phone: string;
  isGuest: boolean;
  totalOrders: number;
  totalSpent: number;
  walletBalance: number;
  lastOrderAt: string | null;
  source: "store1920" | "sales_orders";
}

export async function GET() {
  const db = await readDb();
  const byKey = new Map<string, CustomerSummary>();

  // 1. Seed from backed-up store1920.com customers if present
  try {
    const raw = await readFile(path.join(process.cwd(), "data", "import", "store1920", "customers.json"), "utf8");
    const list = JSON.parse(raw) as Record<string, unknown>[];
    if (Array.isArray(list)) {
      for (const c of list) {
        const email = String(c.email || "").trim().toLowerCase();
        const id = String(c.id || email || c.name || "").trim();
        if (!id) continue;
        byKey.set(email || id, {
          id,
          name: String(c.name || email || "Customer"),
          email: String(c.email || ""),
          phone: String(c.phone || ""),
          isGuest: Boolean(c.isGuest),
          totalOrders: Number(c.totalOrders || 0),
          totalSpent: Number(c.totalSpent || 0),
          walletBalance: Number(c.walletBalance || 0),
          lastOrderAt: typeof c.lastOrderAt === "string" ? c.lastOrderAt : null,
          source: "store1920",
        });
      }
    }
  } catch {
    // No customers.json backup yet — fall back to salesOrders
  }

  // 2. Merge live salesOrders in SQLite
  for (const so of db.salesOrders) {
    const key = (so.customerEmail || so.customerPhone || so.customerName).trim().toLowerCase();
    if (!key) continue;
    const orderTotal = so.lines.reduce((s, l) => s + l.quantity * l.unitPrice, 0);
    const existing = byKey.get(key);
    if (existing) {
      if (existing.source === "sales_orders") {
        existing.totalOrders += 1;
        existing.totalSpent += orderTotal;
      }
      if (!existing.phone && so.customerPhone) existing.phone = so.customerPhone;
      if (!existing.lastOrderAt || so.createdAt > existing.lastOrderAt) existing.lastOrderAt = so.createdAt;
    } else {
      byKey.set(key, {
        id: `CUST-${byKey.size + 1}`,
        name: so.customerName,
        email: so.customerEmail,
        phone: so.customerPhone,
        isGuest: !so.customerEmail,
        totalOrders: 1,
        totalSpent: orderTotal,
        walletBalance: 0,
        lastOrderAt: so.createdAt,
        source: "sales_orders",
      });
    }
  }

  const customers = [...byKey.values()].sort((a, b) => b.totalSpent - a.totalSpent);
  return NextResponse.json({
    total: customers.length,
    customers: customers.slice(0, 500),
  });
}
