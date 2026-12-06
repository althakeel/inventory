import { NextResponse } from "next/server";
import { withDbLock } from "@/lib/server/db";
import { resolveErpApiKey } from "@/lib/server/store1920-erp-client";

const seenEvents = new Map<string, string>();

/**
 * Webhook receiver for Store1920 live stock events:
 * POST /api/erp/stock/events
 * Applies idempotent stock updates by (sku, locationCode) and flags < 20 low stock.
 */
export async function POST(request: Request) {
  const configuredKey = resolveErpApiKey();
  const providedKey = (request.headers.get("x-erp-key") || "").trim();
  if (configuredKey && providedKey !== configuredKey) {
    return NextResponse.json({ code: "UNAUTHORIZED", error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as {
    eventId?: string;
    sku?: string;
    locationCode?: string;
    available?: number;
    reason?: string;
    occurredAt?: string;
    orderId?: string;
    quantityDelta?: number;
  } | null;

  if (!body || !body.eventId || !body.sku || !body.locationCode || typeof body.available !== "number") {
    return NextResponse.json({ code: "BAD_REQUEST", error: "eventId, sku, locationCode, and available are required." }, { status: 400 });
  }
  if (body.available < 0) {
    return NextResponse.json({ code: "UNPROCESSABLE", error: "available cannot be negative." }, { status: 422 });
  }

  const fingerprint = JSON.stringify({
    sku: body.sku,
    locationCode: body.locationCode,
    available: body.available,
    reason: body.reason ?? "",
  });
  const previous = seenEvents.get(body.eventId);
  if (previous) {
    if (previous !== fingerprint) {
      return NextResponse.json({ code: "CONFLICT", error: "Same eventId with different payload." }, { status: 409 });
    }
    return NextResponse.json({
      code: 0,
      message: "success",
      ok: true,
      applied: false,
      duplicate: true,
      balance: {
        sku: body.sku,
        locationCode: body.locationCode,
        available: body.available,
        updatedAt: body.occurredAt || new Date().toISOString(),
      },
    });
  }

  const updatedAt = body.occurredAt || new Date().toISOString();

  await withDbLock((db) => {
    const idx = db.products.findIndex(
      (p) =>
        p.sku.toLowerCase() === body.sku!.toLowerCase() &&
        (p.location.toLowerCase() === body.locationCode!.toLowerCase() || p.location === "Main Warehouse"),
    );
    const nextProducts = [...db.products];
    if (idx >= 0) {
      nextProducts[idx] = {
        ...nextProducts[idx],
        available: body.available!,
        monitored: body.available! < db.settings.defaultThreshold ? true : nextProducts[idx].monitored,
      };
    } else {
      nextProducts.push({
        id: `PRD-${nextProducts.length + 1}`,
        sku: body.sku!,
        name: body.sku!,
        category: "Store1920",
        supplierId: db.suppliers[0]?.id ?? "SUP-1",
        location: body.locationCode!,
        unit: "pcs",
        available: body.available!,
        reserved: 0,
        incoming: 0,
        threshold: db.settings.defaultThreshold,
        reorderQuantity: 40,
        monitored: body.available! < db.settings.defaultThreshold,
        createdAt: updatedAt,
      });
    }
    seenEvents.set(body.eventId!, fingerprint);
    return { db: { ...db, products: nextProducts }, result: true };
  });

  return NextResponse.json({
    code: 0,
    message: "success",
    ok: true,
    applied: true,
    duplicate: false,
    balance: {
      sku: body.sku,
      locationCode: body.locationCode,
      available: body.available,
      updatedAt,
    },
  });
}
