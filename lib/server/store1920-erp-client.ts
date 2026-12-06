/**
 * Official Store1920 ERP Integration API client
 * Base URL: https://www.store1920.com/api/erp
 * Auth: x-erp-key (plus Authorization: Bearer <staff token> for /stock/accepted)
 */

const BASE_URL = (process.env.STORE1920_ERP_BASE_URL || "https://www.store1920.com").replace(/\/$/, "");

export interface ErpLocation {
  locationCode: string;
  name: string;
  active: boolean;
}

export interface ErpProduct {
  sku: string;
  productName: string;
  category: string;
  active: boolean;
  imageUrl?: string | null;
}

export interface ErpStockBalance {
  sku: string;
  locationCode: string;
  available: number;
  updatedAt: string;
}

export function resolveErpApiKey(override?: string): string {
  return (override || process.env.STORE1920_ERP_API_KEY || process.env.ERP_API_KEY || "").trim();
}

async function erpRequest<T>(
  endpoint: string,
  options: {
    method?: "GET" | "POST";
    apiKey?: string;
    staffToken?: string;
    params?: Record<string, string | number | boolean | undefined>;
    body?: unknown;
  } = {},
): Promise<T> {
  const url = new URL(`${BASE_URL}${endpoint}`);
  if (options.params) {
    for (const [k, v] of Object.entries(options.params)) {
      if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
    }
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (options.apiKey) headers["x-erp-key"] = options.apiKey;
  if (options.staffToken) headers.Authorization = `Bearer ${options.staffToken}`;

  const res = await fetch(url, {
    method: options.method ?? "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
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
    const code = json.code ? `[${String(json.code)}] ` : "";
    const msg = String(json.error || json.message || text).slice(0, 220);
    throw new Error(`Store1920 ERP API ${endpoint} (${res.status}): ${code}${msg}`);
  }
  return json as T;
}

export async function fetchErpLocations(apiKey: string): Promise<ErpLocation[]> {
  const res = await erpRequest<{ locations?: ErpLocation[] }>("/api/erp/locations", { apiKey });
  return res.locations ?? [];
}

export async function fetchErpProducts(
  apiKey: string,
  opts: { updatedSince?: string; maxPages?: number } = {},
): Promise<ErpProduct[]> {
  const all: ErpProduct[] = [];
  let cursor: string | undefined;
  const maxPages = opts.maxPages ?? 50;
  for (let i = 0; i < maxPages; i++) {
    const res = await erpRequest<{ products?: ErpProduct[]; nextCursor?: string | null }>("/api/erp/products", {
      apiKey,
      params: { active: true, limit: 500, cursor, updatedSince: opts.updatedSince },
    });
    const batch = res.products ?? [];
    all.push(...batch);
    if (!res.nextCursor || batch.length === 0) break;
    cursor = res.nextCursor;
  }
  return all;
}

/**
 * Supplier / vendor master data. store1920.com must publish GET /api/erp/suppliers
 * (not available yet — returns 404). Field names here are the expected shape and can be
 * adjusted once the endpoint is live.
 */
export interface ErpSupplier {
  id: string;
  name: string;
  contact?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  currency?: string | null;
  paymentTerms?: string | null;
  leadDays?: number | null;
  active?: boolean;
}

export async function fetchErpSuppliers(
  apiKey: string,
  opts: { maxPages?: number } = {},
): Promise<ErpSupplier[]> {
  const all: ErpSupplier[] = [];
  let cursor: string | undefined;
  const maxPages = opts.maxPages ?? 50;
  for (let i = 0; i < maxPages; i++) {
    const res = await erpRequest<{ suppliers?: ErpSupplier[]; nextCursor?: string | null }>("/api/erp/suppliers", {
      apiKey,
      params: { limit: 500, cursor },
    });
    const batch = res.suppliers ?? [];
    all.push(...batch);
    if (!res.nextCursor || batch.length === 0) break;
    cursor = res.nextCursor;
  }
  return all;
}

export async function fetchErpStock(
  apiKey: string,
  opts: { below?: number; locationCode?: string; updatedSince?: string; maxPages?: number } = {},
): Promise<ErpStockBalance[]> {
  const all: ErpStockBalance[] = [];
  let cursor: string | undefined;
  const maxPages = opts.maxPages ?? 200;
  for (let i = 0; i < maxPages; i++) {
    const res = await erpRequest<{ balances?: ErpStockBalance[]; nextCursor?: string | null }>("/api/erp/stock", {
      apiKey,
      params: {
        below: opts.below,
        locationCode: opts.locationCode,
        updatedSince: opts.updatedSince,
        limit: 500,
        cursor,
      },
    });
    const batch = res.balances ?? [];
    all.push(...batch);
    if (!res.nextCursor || batch.length === 0) break;
    cursor = res.nextCursor;
  }
  return all;
}

export async function postErpStockAccepted(
  apiKey: string,
  staffToken: string,
  payload: {
    sku: string;
    locationCode: string;
    acceptedQuantity: number;
    receiptNumber: string;
    purchaseOrderNumber: string;
  },
) {
  return erpRequest<{ ok: boolean; applied: boolean; duplicate: boolean; balance?: ErpStockBalance }>(
    "/api/erp/stock/accepted",
    {
      method: "POST",
      apiKey,
      staffToken,
      body: payload,
    },
  );
}

export async function createErpStaffSession(email: string, password: string) {
  return erpRequest<{
    token: string;
    expiresAt?: string;
    staff: { id: string; name: string; email: string; role: string };
  }>("/api/erp/staff/session", {
    method: "POST",
    body: { email, password },
  });
}
