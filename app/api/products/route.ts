import { NextResponse } from "next/server";
import { getSessionUserId, hydrateState, jsonError } from "@/lib/server/auth";
import { withDbLock } from "@/lib/server/db";
import type { Activity, Product, State } from "@/lib/types";

type Outcome =
  | { ok: false; status: number; error: string }
  | { ok: true; status: number; product: Product; state: State };

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    sku?: string;
    name?: string;
    category?: string;
    location?: string;
    unit?: string;
    available?: number;
    threshold?: number;
    reorderQuantity?: number;
    monitored?: boolean;
    supplierId?: string;
  };

  const sku = (body.sku || "").trim();
  const name = (body.name || "").trim();
  if (!sku) return jsonError("SKU is required.", 400);
  if (!name) return jsonError("Product name is required.", 400);

  const location = (body.location || "Sharjah fulfilment").trim();
  const category = (body.category || "Store1920").trim();
  const unit = (body.unit || "pcs").trim();
  const available = Math.max(0, Math.floor(Number(body.available ?? 0) || 0));
  const threshold = Math.max(1, Math.floor(Number(body.threshold ?? 20) || 20));
  const reorderQuantity = Math.max(1, Math.floor(Number(body.reorderQuantity ?? 40) || 40));

  const outcome = await withDbLock<Outcome>(async (db) => {
    const sessionUserId = await getSessionUserId();
    const user = db.users.find((u) => u.id === sessionUserId) ?? null;
    if (!user) return { result: { ok: false, error: "Sign in required.", status: 401 } };

    const duplicate = db.products.find(
      (p) => p.sku.toLowerCase() === sku.toLowerCase() && p.location.toLowerCase() === location.toLowerCase(),
    );
    if (duplicate) {
      return { result: { ok: false, error: `SKU "${sku}" already exists in ${location}.`, status: 409 } };
    }

    const created: Product = {
      id: `PRD-${Date.now().toString(36).toUpperCase()}`,
      sku,
      name,
      category,
      supplierId: body.supplierId || db.suppliers[0]?.id || "SUP-1",
      location,
      unit,
      available,
      reserved: 0,
      incoming: 0,
      threshold,
      reorderQuantity,
      monitored: body.monitored ?? true,
      createdAt: new Date().toISOString(),
    };

    const act: Activity = {
      id: `ACT-${Date.now().toString(36)}`,
      at: created.createdAt,
      actor: user.name,
      text: `Created product ${created.name} (${created.sku}) in ${created.location} with ${created.available} ${created.unit}.`,
      href: `/inventory/${created.id}`,
    };

    const nextDb = {
      ...db,
      products: [created, ...db.products],
      activity: [act, ...db.activity],
    };

    return {
      db: nextDb,
      result: { ok: true, status: 201, product: created, state: hydrateState(nextDb, user) },
    };
  });

  if (!outcome.ok) {
    return jsonError(outcome.error, outcome.status);
  }
  return NextResponse.json({ product: outcome.product, state: outcome.state }, { status: 201 });
}
