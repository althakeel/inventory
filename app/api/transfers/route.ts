import { NextResponse } from "next/server";
import { getSessionUserId, hydrateState, jsonError } from "@/lib/server/auth";
import { withDbLock } from "@/lib/server/db";
import type { Activity, Movement, Product, State } from "@/lib/types";

type Outcome =
  | { ok: false; status: number; error: string }
  | { ok: true; status: number; state: State };

/**
 * Multi-warehouse transfer (e.g. Sharjah fulfilment <-> Dubai staging)
 * or stock adjustment in the local SQLite database.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    mode?: "transfer" | "adjust";
    sourceProductId?: string;
    destinationLocation?: string;
    quantity?: number;
    reason?: string;
  };

  const mode = body.mode === "adjust" ? "adjust" : "transfer";
  const qty = Math.floor(Number(body.quantity || 0));
  if (!body.sourceProductId) return jsonError("Select a product.", 400);
  if (mode === "transfer" && qty <= 0) return jsonError("Transfer quantity must be greater than 0.", 400);
  if (mode === "adjust" && qty === 0) return jsonError("Adjustment quantity cannot be 0.", 400);

  const outcome = await withDbLock<Outcome>(async (db) => {
    const sessionUserId = await getSessionUserId();
    const user = db.users.find((u) => u.id === sessionUserId) ?? null;
    if (!user) return { result: { ok: false, status: 401, error: "Sign in required." } };

    const source = db.products.find((p) => p.id === body.sourceProductId);
    if (!source) return { result: { ok: false, status: 404, error: "Product not found." } };

    const now = new Date().toISOString();
    const nextProducts: Product[] = [...db.products];
    const nextMovements: Movement[] = [...db.movements];
    const reason = (body.reason || (mode === "transfer" ? "Inter-warehouse transfer" : "Stock adjustment")).trim();

    if (mode === "adjust") {
      const nextAvail = source.available + qty;
      if (nextAvail < 0) {
        return { result: { ok: false, status: 422, error: `Cannot reduce below 0 (current: ${source.available}).` } };
      }
      const idx = nextProducts.findIndex((p) => p.id === source.id);
      nextProducts[idx] = { ...source, available: nextAvail };
      nextMovements.unshift({
        id: `MOV-${Date.now().toString(36)}`,
        productId: source.id,
        kind: "adjustment",
        quantity: qty,
        at: now,
        actor: user.name,
        note: `${reason} (after: ${nextAvail})`,
      });
      const act: Activity = {
        id: `ACT-${Date.now().toString(36)}`,
        at: now,
        actor: user.name,
        text: `Adjusted ${source.sku} (${source.location}) by ${qty > 0 ? `+${qty}` : qty} → ${nextAvail} available (${reason}).`,
        href: `/inventory/${source.id}`,
      };
      const nextDb = { ...db, products: nextProducts, movements: nextMovements, activity: [act, ...db.activity] };
      return { db: nextDb, result: { ok: true, status: 200, state: hydrateState(nextDb, user) } };
    }

    // Inter-warehouse transfer
    const destLoc = (body.destinationLocation || "").trim();
    if (!destLoc) return { result: { ok: false, status: 400, error: "Select a destination warehouse." } };
    if (destLoc.toLowerCase() === source.location.toLowerCase()) {
      return { result: { ok: false, status: 400, error: "Destination warehouse must be different from source warehouse." } };
    }
    if (source.available < qty) {
      return { result: { ok: false, status: 422, error: `Only ${source.available} available in ${source.location}.` } };
    }

    const srcIdx = nextProducts.findIndex((p) => p.id === source.id);
    const srcAfter = source.available - qty;
    nextProducts[srcIdx] = { ...source, available: srcAfter };

    const destIdx = nextProducts.findIndex(
      (p) => p.sku.toLowerCase() === source.sku.toLowerCase() && p.location.toLowerCase() === destLoc.toLowerCase(),
    );
    let destProduct: Product;
    if (destIdx >= 0) {
      destProduct = { ...nextProducts[destIdx], available: nextProducts[destIdx].available + qty };
      nextProducts[destIdx] = destProduct;
    } else {
      destProduct = {
        ...source,
        id: `PRD-${Date.now().toString(36).toUpperCase()}`,
        location: destLoc,
        available: qty,
        reserved: 0,
        incoming: 0,
        createdAt: now,
      };
      nextProducts.unshift(destProduct);
    }

    nextMovements.unshift(
      {
        id: `MOV-${Date.now().toString(36)}-OUT`,
        productId: source.id,
        kind: "adjustment",
        quantity: -qty,
        at: now,
        actor: user.name,
        note: `Transferred ${qty} to ${destLoc} · ${reason} (after: ${srcAfter})`,
      },
      {
        id: `MOV-${Date.now().toString(36)}-IN`,
        productId: destProduct.id,
        kind: "adjustment",
        quantity: qty,
        at: now,
        actor: user.name,
        note: `Received ${qty} from ${source.location} · ${reason} (after: ${destProduct.available})`,
      },
    );

    const act: Activity = {
      id: `ACT-${Date.now().toString(36)}`,
      at: now,
      actor: user.name,
      text: `Transferred ${qty}× ${source.sku} from ${source.location} → ${destLoc}.`,
      href: `/transfers`,
    };

    const nextDb = { ...db, products: nextProducts, movements: nextMovements, activity: [act, ...db.activity] };
    return { db: nextDb, result: { ok: true, status: 200, state: hydrateState(nextDb, user) } };
  });

  if (!outcome.ok) return jsonError(outcome.error, outcome.status);
  return NextResponse.json({ state: outcome.state });
}
