import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { getSessionUserId, hydrateState, jsonError } from "@/lib/server/auth";
import { withDbLock } from "@/lib/server/db";
import type { PaymentStatus, Product, SalesOrder, SalesOrderLine, SalesOrderStatus } from "@/lib/types";

const STORE_BASE_URL = "https://www.store1920.com";
const PAGE_LIMIT = 100;
const MAX_PAGES = 1000; // up to 100,000 orders

function mapStatus(raw?: string): SalesOrderStatus {
  const s = (raw || "").toUpperCase();
  if (s === "DELIVERED") return "delivered";
  if (s === "SHIPPED") return "shipped";
  if (s === "PACKED" || s === "LABEL_READY") return "packed";
  if (s === "CANCELLED" || s === "REFUNDED" || s === "PAYMENT_FAILED") return "cancelled";
  return "confirmed";
}

function mapPayment(method?: string, paymentStatus?: string, isPaid?: boolean): PaymentStatus {
  if (isPaid || (paymentStatus || "").toUpperCase() === "PAID") return "paid";
  if ((method || "").toUpperCase() === "COD") return "cod";
  return "pending";
}

async function fetchStoreJson(endpoint: string, token: string, params: Record<string, string | number> = {}) {
  const url = new URL(STORE_BASE_URL + endpoint);
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, String(v));
  }
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    cache: "no-store",
  });
  const text = await res.text();
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    throw new Error(`store1920.com ${endpoint} returned ${res.status}: ${String(json.error || json.message || text).slice(0, 200)}`);
  }
  return json;
}

/**
 * Walks every page of a store1920.com list endpoint.
 * Stops when the API says it is on the last page, or when a page comes back short.
 */
async function fetchAllPages(
  endpoint: string,
  listKey: string,
  token: string,
  params: Record<string, string | number>,
): Promise<{ items: Record<string, unknown>[]; pages: number; reportedTotal?: number }> {
  const items: Record<string, unknown>[] = [];
  let reportedTotal: number | undefined;
  let pages = 0;

  for (let page = 1; page <= MAX_PAGES; page++) {
    const body = await fetchStoreJson(endpoint, token, { ...params, limit: PAGE_LIMIT, page });
    pages = page;
    const batch = (Array.isArray(body[listKey]) ? body[listKey] : []) as Record<string, unknown>[];
    items.push(...batch);

    const pagination = body.pagination as { totalPages?: number; pages?: number; total?: number } | undefined;
    const totalPages =
      pagination?.totalPages ??
      pagination?.pages ??
      (typeof body.totalPages === "number" ? (body.totalPages as number) : undefined);
    if (typeof pagination?.total === "number") reportedTotal = pagination.total;
    else if (typeof body.total === "number") reportedTotal = body.total as number;

    if (batch.length === 0) break;
    if (totalPages !== undefined) {
      if (page >= totalPages) break;
    } else if (batch.length < PAGE_LIMIT) {
      break;
    }
  }
  return { items, pages, reportedTotal };
}

/** Highest numeric suffix among existing SO-### ids, so new ids never collide. */
function highestSalesOrderNumber(ids: string[]): number {
  let max = 1040;
  for (const id of ids) {
    const m = /^SO-(\d+)$/.exec(id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return max;
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { token?: string; quick?: boolean };
  const token = (body.token || "").trim().replace(/^Bearer\s+/i, "");
  if (!token) {
    return jsonError("Sign in with Google (or provide a seller Firebase ID token) to import.", 400);
  }

  const quick = Boolean(body.quick);
  let remoteOrders: Record<string, unknown>[] = [];
  let remoteCustomers: Record<string, unknown>[] = [];
  let ordersMeta: { pages: number; reportedTotal?: number } = { pages: 0 };
  let customersMeta: { pages: number; reportedTotal?: number } = { pages: 0 };

  try {
    if (quick) {
      const page1 = await fetchStoreJson("/api/store/orders", token, {
        status: "ALL",
        payment: "ALL",
        limit: 25,
        page: 1,
      });
      remoteOrders = (Array.isArray(page1.orders) ? page1.orders : []) as Record<string, unknown>[];
      const pagination = page1.pagination as { total?: number } | undefined;
      ordersMeta = { pages: 1, reportedTotal: pagination?.total };
    } else {
      const orders = await fetchAllPages("/api/store/orders", "orders", token, { status: "ALL", payment: "ALL" });
      remoteOrders = orders.items;
      ordersMeta = { pages: orders.pages, reportedTotal: orders.reportedTotal };
    }
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Failed to fetch orders from store1920.com.", 502);
  }

  if (!quick) {
    try {
      const customers = await fetchAllPages("/api/store/customers", "customers", token, { view: "all" });
      remoteCustomers = customers.items;
      customersMeta = { pages: customers.pages, reportedTotal: customers.reportedTotal };
    } catch {
      // Customers endpoint is optional if the seller lacks that permission.
    }

    // Keep a raw backup of what was fetched.
    try {
      const outDir = path.join(process.cwd(), "data", "import", "store1920");
      await mkdir(outDir, { recursive: true });
      await writeFile(path.join(outDir, "orders.json"), JSON.stringify(remoteOrders, null, 2), "utf8");
      await writeFile(path.join(outDir, "customers.json"), JSON.stringify(remoteCustomers, null, 2), "utf8");
    } catch {
      // Backup failure is non-fatal.
    }
  }

  const outcome = await withDbLock(async (db) => {
    const sessionUserId = await getSessionUserId();
    const user = db.users.find((u) => u.id === sessionUserId) ?? null;

    const existingExt = new Set(db.salesOrders.map((so) => so.externalOrderNumber));
    const products: Product[] = [...db.products];
    const productBySku = new Map<string, Product>();
    const productByName = new Map<string, Product>();
    for (const p of products) {
      productBySku.set(p.sku.toLowerCase(), p);
      productByName.set(p.name.toLowerCase(), p);
    }

    let nextSoNumber = highestSalesOrderNumber(db.salesOrders.map((so) => so.id));
    const newOrders: SalesOrder[] = [];
    let addedProducts = 0;

    for (const raw of remoteOrders) {
      const extNum = String(raw.shortOrderNumber || raw.orderNumber || raw._id || "").trim();
      if (!extNum || existingExt.has(extNum)) continue;

      const addr = (raw.shippingAddress || raw.addressId || {}) as Record<string, unknown>;
      const userRef = (raw.userId && typeof raw.userId === "object" ? raw.userId : {}) as Record<string, unknown>;
      const customerName = String(raw.guestName || addr.name || userRef.name || "store1920 Customer");
      const customerEmail = String(raw.guestEmail || userRef.email || "");
      const customerPhone = String(raw.guestPhone || addr.phone || "");
      const shippingAddress = [addr.street, addr.city, addr.state, addr.country].filter(Boolean).join(", ");

      const rawItems = (Array.isArray(raw.orderItems) ? raw.orderItems : []) as Record<string, unknown>[];
      const lines: SalesOrderLine[] = [];

      for (const item of rawItems) {
        const prodObj = (item.productId && typeof item.productId === "object" ? item.productId : {}) as Record<string, unknown>;
        const sku = String(prodObj.sku || item.sku || prodObj._id || item.productId || "STORE-SKU").trim();
        const name = String(prodObj.name || prodObj.title || item.name || `Store1920 Item ${sku}`).trim();
        const qty = Math.max(1, Number(item.quantity || 1));
        const unitPrice = Math.max(0, Number(item.price ?? prodObj.price ?? 0));

        let product = productBySku.get(sku.toLowerCase()) ?? productByName.get(name.toLowerCase());
        if (!product) {
          const created: Product = {
            id: `PRD-${products.length + 1}`,
            sku,
            name,
            category: String(prodObj.category || "Store1920"),
            supplierId: db.suppliers[0]?.id ?? "SUP-1",
            location: "Main Warehouse",
            unit: "pcs",
            available: Math.max(0, Number(prodObj.stock ?? prodObj.quantity ?? 0)),
            reserved: 0,
            incoming: 0,
            threshold: db.settings.defaultThreshold,
            reorderQuantity: 40,
            monitored: true,
            createdAt: new Date().toISOString(),
          };
          products.push(created);
          productBySku.set(sku.toLowerCase(), created);
          productByName.set(name.toLowerCase(), created);
          product = created;
          addedProducts += 1;
        }
        lines.push({ productId: product.id, quantity: qty, unitPrice });
      }

      if (lines.length === 0) continue;

      nextSoNumber += 1;
      const createdAt = typeof raw.createdAt === "string" ? raw.createdAt : new Date().toISOString();
      const updatedAt = typeof raw.updatedAt === "string" ? raw.updatedAt : createdAt;

      newOrders.push({
        id: `SO-${nextSoNumber}`,
        externalOrderNumber: extNum,
        channel: "store1920.com",
        customerName,
        customerEmail,
        customerPhone,
        shippingAddress,
        paymentStatus: mapPayment(String(raw.paymentMethod || ""), String(raw.paymentStatus || ""), Boolean(raw.isPaid)),
        status: mapStatus(String(raw.status || "")),
        createdAt,
        updatedAt,
        carrier: raw.courier ? String(raw.courier) : undefined,
        trackingNumber: raw.trackingId ? String(raw.trackingId) : undefined,
        notes: raw.notes ? String(raw.notes) : "",
        lines,
      });
      existingExt.add(extNum);
    }

    const nextDb = {
      ...db,
      products,
      salesOrders: [...newOrders, ...db.salesOrders],
    };

    return {
      db: nextDb,
      result: {
        state: hydrateState(nextDb, user),
        summary: {
          fetchedOrders: remoteOrders.length,
          reportedOrderTotal: ordersMeta.reportedTotal ?? null,
          ordersPagesFetched: ordersMeta.pages,
          importedOrders: newOrders.length,
          addedProducts,
          fetchedCustomers: remoteCustomers.length,
          reportedCustomerTotal: customersMeta.reportedTotal ?? null,
        },
      },
    };
  });

  return NextResponse.json(outcome);
}
