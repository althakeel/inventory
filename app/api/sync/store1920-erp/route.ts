import { NextResponse } from "next/server";
import { getSessionUserId, hydrateState, jsonError } from "@/lib/server/auth";
import { withDbLock } from "@/lib/server/db";
import {
  fetchErpLocations,
  fetchErpProducts,
  fetchErpStock,
  resolveErpApiKey,
} from "@/lib/server/store1920-erp-client";
import type { Product } from "@/lib/types";

/** Small overlap so balances changed during the previous run are never missed. */
const OVERLAP_MS = 60_000;

/**
 * Syncs the official Store1920 ERP API into the local SQLite database.
 *
 *  - full (default): all locations, active products, and every stock balance
 *  - incremental: `{ "incremental": true }` pulls only rows changed since the last successful run
 *
 * The ERP key is read from `.env.local` on the server (STORE1920_ERP_API_KEY or ERP_API_KEY).
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { incremental?: boolean };
  const apiKey = resolveErpApiKey();
  if (!apiKey) {
    return jsonError("Missing ERP key. Set STORE1920_ERP_API_KEY (or ERP_API_KEY) in .env.local and restart.", 400);
  }

  const startedAt = new Date().toISOString();

  // Work out the incremental window from the last successful run.
  const lastSync = await withDbLock((db) => ({ db: undefined, result: db.settings.erpLastSyncAt }));
  const updatedSince =
    body.incremental && lastSync
      ? new Date(new Date(lastSync).getTime() - OVERLAP_MS).toISOString()
      : undefined;

  let locations;
  let erpProducts;
  let balances;
  try {
    [locations, erpProducts, balances] = await Promise.all([
      fetchErpLocations(apiKey),
      fetchErpProducts(apiKey, { updatedSince }),
      fetchErpStock(apiKey, { updatedSince }),
    ]);
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Store1920 ERP sync failed.", 502);
  }

  const locationNameByCode = new Map(locations.map((l) => [l.locationCode, l.name]));
  const productBySku = new Map(erpProducts.filter((p) => p.sku).map((p) => [p.sku.toLowerCase(), p]));

  const outcome = await withDbLock(async (db) => {
    const sessionUserId = await getSessionUserId();
    const user = db.users.find((u) => u.id === sessionUserId) ?? null;

    const nextProducts: Product[] = [...db.products];
    const keyFor = (sku: string, location: string) => `${sku.toLowerCase()}::${location.toLowerCase()}`;
    const indexByKey = new Map(nextProducts.map((p, idx) => [keyFor(p.sku, p.location), idx]));

    let created = 0;
    let updated = 0;

    // Upsert one row per SKU + warehouse. Warehouses are never merged.
    for (const bal of balances) {
      if (!bal.sku) continue;
      const meta = productBySku.get(bal.sku.toLowerCase());
      const locationLabel = locationNameByCode.get(bal.locationCode) || bal.locationCode;
      const k = keyFor(bal.sku, locationLabel);
      const available = Math.max(0, Number(bal.available ?? 0));
      const existingIdx = indexByKey.get(k);

      if (existingIdx !== undefined) {
        nextProducts[existingIdx] = {
          ...nextProducts[existingIdx],
          name: meta?.productName || nextProducts[existingIdx].name,
          category: meta?.category || nextProducts[existingIdx].category,
          imageUrl: meta?.imageUrl || nextProducts[existingIdx].imageUrl,
          available,
          monitored: available < db.settings.defaultThreshold,
        };
        updated += 1;
      } else {
        const prod: Product = {
          id: `PRD-${nextProducts.length + 1}`,
          sku: bal.sku,
          name: meta?.productName || bal.sku,
          category: meta?.category || "Store1920",
          imageUrl: meta?.imageUrl || undefined,
          supplierId: db.suppliers[0]?.id ?? "",
          location: locationLabel,
          unit: "pcs",
          available,
          reserved: 0,
          incoming: 0,
          threshold: db.settings.defaultThreshold,
          reorderQuantity: 40,
          monitored: available < db.settings.defaultThreshold,
          createdAt: bal.updatedAt || new Date().toISOString(),
        };
        indexByKey.set(k, nextProducts.length);
        nextProducts.push(prod);
        created += 1;
      }
    }

    const nextDb = {
      ...db,
      products: nextProducts,
      settings: { ...db.settings, erpLastSyncAt: startedAt },
    };
    return {
      db: nextDb,
      result: {
        state: hydrateState(nextDb, user),
        summary: {
          mode: updatedSince ? "incremental" : "full",
          updatedSince: updatedSince ?? null,
          locations: locations.length,
          catalogProducts: erpProducts.length,
          stockBalances: balances.length,
          created,
          updated,
          syncedAt: startedAt,
        },
      },
    };
  });

  return NextResponse.json(outcome);
}
