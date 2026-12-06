// Step 1 of the store1920.com import: download raw responses for review.
//
// Usage (PowerShell):
//   $env:STORE1920_ID_TOKEN = "<Firebase ID token of a seller account>"
//   node scripts/fetch-store1920.mjs
//
// Optional:
//   $env:STORE1920_BASE_URL = "https://www.store1920.com"   (default)
//
// Output: data/import/store1920/*.json  (raw responses, nothing written to the ERP DB)

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const BASE_URL = (process.env.STORE1920_BASE_URL || "https://www.store1920.com").replace(/\/$/, "");
const TOKEN = process.env.STORE1920_ID_TOKEN;
const OUT_DIR = path.join(process.cwd(), "data", "import", "store1920");
const MAX_PAGES = 500; // safety limit

if (!TOKEN) {
  console.error("Missing STORE1920_ID_TOKEN. Set it to a seller Firebase ID token and rerun.");
  process.exit(1);
}

async function getJson(endpoint, params = {}) {
  const url = new URL(BASE_URL + endpoint);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, String(value));
  }
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
  });
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = { raw: text };
  }
  if (!res.ok) {
    throw new Error(`${res.status} ${endpoint} ${JSON.stringify(body).slice(0, 300)}`);
  }
  return body;
}

/** Walks a paginated endpoint until pagination.totalPages is reached. */
async function fetchAllPages(endpoint, listKey, params) {
  const items = [];
  let first = null;
  for (let page = 1; page <= MAX_PAGES; page++) {
    const body = await getJson(endpoint, { ...params, page });
    if (page === 1) first = body;
    const batch = body[listKey] ?? [];
    items.push(...batch);
    const totalPages = body.pagination?.totalPages ?? 1;
    if (batch.length === 0 || page >= totalPages) break;
  }
  return { items, first };
}

async function save(name, data) {
  const file = path.join(OUT_DIR, `${name}.json`);
  await writeFile(file, JSON.stringify(data, null, 2), "utf8");
  const count = Array.isArray(data) ? data.length : "-";
  console.log(`saved ${name}.json (${count} records)`);
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });

  // 1. Orders (all statuses, first page keeps counts + pagination)
  const orders = await fetchAllPages("/api/store/orders", "orders", { limit: 100, status: "ALL", payment: "ALL" });
  await save("orders", orders.items);
  await save("orders-first-page-meta", { pagination: orders.first?.pagination, counts: orders.first?.counts });

  // 2. Returned + packed lists
  for (const [name, endpoint] of [
    ["orders-returned", "/api/store/orders/returned"],
    ["orders-packed", "/api/store/orders/packed"],
  ]) {
    try {
      const list = await fetchAllPages(endpoint, "orders", { limit: 100 });
      await save(name, list.items);
    } catch (error) {
      console.warn(`skipped ${name}: ${error.message}`);
    }
  }

  // 3. Customers (aggregated from orders, guest + registered)
  const customers = await fetchAllPages("/api/store/customers", "customers", { limit: 50, view: "all" });
  await save("customers", customers.items);

  // 4. Registered customers (accounts)
  try {
    const registered = await fetchAllPages("/api/store/registered-customers", "customers", { filter: "all" });
    await save("registered-customers", registered.items);
  } catch (error) {
    console.warn(`skipped registered-customers: ${error.message}`);
  }

  // 5. Detailed profile per customer (orders, abandoned carts, wallet, activity)
  const details = [];
  for (const customer of customers.items) {
    const id = customer.id;
    if (!id) continue;
    try {
      details.push(await getJson(`/api/store/customers/${encodeURIComponent(id)}`));
    } catch (error) {
      details.push({ id, error: error.message });
    }
  }
  await save("customer-details", details);

  console.log("\nDone. Review data/import/store1920/*.json before the mapping step.");
}

main().catch((error) => {
  console.error("Fetch failed:", error.message);
  process.exit(1);
});
