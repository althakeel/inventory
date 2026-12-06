import { NextResponse } from "next/server";
import { getSessionUserId, hydrateState, jsonError } from "@/lib/server/auth";
import { withDbLock } from "@/lib/server/db";
import type { Activity, OrderLine, PurchaseOrder, State } from "@/lib/types";

type Outcome =
  | { ok: false; status: number; error: string }
  | { ok: true; status: number; order: PurchaseOrder; state: State };

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    poNumber?: string;
    supplierId?: string;
    location?: string;
    deliveryAddress?: string;
    reference?: string;
    expectedDate?: string;
    paymentTerms?: string;
    shipmentPreference?: string;
    notes?: string;
    lines?: { productId: string; quantity: number; unitCost: number; taxRate?: number }[];
  };

  if (!body.supplierId) return jsonError("Select a vendor.", 400);
  const rawLines = Array.isArray(body.lines) ? body.lines.filter((l) => l.productId && l.quantity > 0) : [];
  if (rawLines.length === 0) return jsonError("Add at least one item to the purchase order.", 400);

  const outcome = await withDbLock<Outcome>(async (db) => {
    const sessionUserId = await getSessionUserId();
    const user = db.users.find((u) => u.id === sessionUserId) ?? null;
    if (!user) return { result: { ok: false, error: "Sign in required.", status: 401 } };

    const supplier = db.suppliers.find((s) => s.id === body.supplierId);
    if (!supplier) return { result: { ok: false, error: "Selected vendor not found.", status: 404 } };

    const now = new Date().toISOString();
    const seq = db.orders.length + 1;
    const id = (body.poNumber || `PO-${String(seq).padStart(5, "0")}`).trim();

    const lines: OrderLine[] = rawLines.map((l) => ({
      productId: l.productId,
      quantity: Math.max(1, Math.floor(Number(l.quantity))),
      received: 0,
      accepted: 0,
      rejected: 0,
      damaged: 0,
      unitPrice: Math.max(0, Number(l.unitCost) || 0),
    }));

    const po: PurchaseOrder = {
      id,
      supplierId: supplier.id,
      quotationRef: body.reference?.trim() || undefined,
      currency: supplier.currency || "AED",
      paymentTerms: body.paymentTerms || supplier.defaultPaymentTerms || "Due on Receipt",
      status: "open",
      expectedDelivery: body.expectedDate || now.slice(0, 10),
      createdAt: now,
      createdBy: user.id,
      notes: [
        body.notes,
        body.location ? `Location: ${body.location}` : "",
        body.shipmentPreference ? `Shipment: ${body.shipmentPreference}` : "",
        body.deliveryAddress ? `Deliver to: ${body.deliveryAddress}` : "",
      ]
        .filter(Boolean)
        .join(" · "),
      lines,
    };

    const nextProducts = db.products.map((p) => {
      const line = lines.find((l) => l.productId === p.id);
      return line ? { ...p, incoming: p.incoming + line.quantity } : p;
    });

    const act: Activity = {
      id: `ACT-${Date.now().toString(36)}`,
      at: now,
      actor: user.name,
      text: `Issued purchase order ${po.id} to ${supplier.name} (${lines.length} item${lines.length === 1 ? "" : "s"}).`,
      href: `/purchase-orders/${po.id}`,
    };

    const nextDb = {
      ...db,
      products: nextProducts,
      orders: [po, ...db.orders],
      activity: [act, ...db.activity],
    };

    return {
      db: nextDb,
      result: { ok: true, status: 201, order: po, state: hydrateState(nextDb, user) },
    };
  });

  if (!outcome.ok) {
    return jsonError(outcome.error, outcome.status);
  }
  return NextResponse.json({ order: outcome.order, state: outcome.state }, { status: 201 });
}
