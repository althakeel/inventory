import { NextResponse } from "next/server";
import { getSessionUserId, hydrateState, jsonError } from "@/lib/server/auth";
import { withDbLock } from "@/lib/server/db";
import { fetchErpSuppliers, resolveErpApiKey, type ErpSupplier } from "@/lib/server/store1920-erp-client";
import type { Supplier } from "@/lib/types";

const ERP_PREFIX = "SUP-ERP-";

/**
 * Imports supplier master data from store1920.com into the local vendor list.
 * Upserts by the store's supplier id, so manually created vendors are never touched.
 */
export async function POST() {
  const apiKey = resolveErpApiKey();
  if (!apiKey) {
    return jsonError("Missing ERP key. Set STORE1920_ERP_API_KEY (or ERP_API_KEY) in .env.local and restart.", 400);
  }

  let erpSuppliers: ErpSupplier[];
  try {
    erpSuppliers = await fetchErpSuppliers(apiKey);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Supplier sync failed.";
    if (message.includes("(404)")) {
      return jsonError(
        "store1920.com has not published a supplier endpoint yet (GET /api/erp/suppliers). Ask the store team to add it, then sync again.",
        409,
      );
    }
    return jsonError(message, 502);
  }

  const timestamp = new Date().toISOString();

  const outcome = await withDbLock(async (db) => {
    const sessionUserId = await getSessionUserId();
    const user = db.users.find((u) => u.id === sessionUserId) ?? null;

    const suppliers: Supplier[] = [...db.suppliers];
    const indexById = new Map(suppliers.map((s, idx) => [s.id, idx]));
    let created = 0;
    let updated = 0;

    for (const s of erpSuppliers) {
      if (!s.id || !s.name) continue;
      const id = `${ERP_PREFIX}${s.id}`;
      const next: Supplier = {
        id,
        name: s.name.trim(),
        contact: s.contact?.trim() || "",
        email: s.email?.trim() || "",
        phone: s.phone?.trim() || "",
        address: s.address?.trim() || "",
        leadDays: typeof s.leadDays === "number" ? s.leadDays : 7,
        defaultPaymentTerms: s.paymentTerms?.trim() || "Net 30",
        currency: s.currency?.trim() || "AED",
        createdAt: timestamp,
      };
      const existing = indexById.get(id);
      if (existing !== undefined) {
        suppliers[existing] = { ...suppliers[existing], ...next, createdAt: suppliers[existing].createdAt };
        updated += 1;
      } else {
        indexById.set(id, suppliers.length);
        suppliers.push(next);
        created += 1;
      }
    }

    const nextDb = {
      ...db,
      suppliers,
      activity: [
        {
          id: `AC-${Math.random().toString(36).slice(2, 8)}`,
          at: timestamp,
          actor: user?.name ?? "System",
          text: `Imported suppliers from store1920.com: ${created} new, ${updated} updated.`,
          href: "/suppliers",
        },
        ...db.activity,
      ].slice(0, 60),
    };

    return {
      db: nextDb,
      result: {
        state: hydrateState(nextDb, user),
        summary: { fetched: erpSuppliers.length, created, updated, syncedAt: timestamp },
      },
    };
  });

  return NextResponse.json(outcome);
}
