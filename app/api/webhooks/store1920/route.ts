import { NextResponse } from "next/server";
import { getSessionUserId, hydrateState, jsonError, resolveActiveUser } from "@/lib/server/auth";
import { withDbLock } from "@/lib/server/db";
import { WorkflowError } from "@/lib/server/engine";
import { createSalesOrder } from "@/lib/server/sales-engine";
import type { PaymentStatus, SalesChannel } from "@/lib/types";

/**
 * Webhook endpoint for store1920.com (and Store1920 mobile app) orders.
 * Accepts order payloads with items matched by SKU or productId, reserves stock,
 * records sales movements, and runs the low-stock evaluator (< 20 trigger).
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    externalOrderNumber?: string;
    orderNumber?: string;
    channel?: SalesChannel;
    customerName?: string;
    customerEmail?: string;
    customerPhone?: string;
    shippingAddress?: string;
    paymentStatus?: PaymentStatus;
    notes?: string;
    lines?: { productId?: string; sku?: string; quantity: number; unitPrice?: number }[];
    items?: { productId?: string; sku?: string; quantity: number; unitPrice?: number }[];
  };

  const lines = Array.isArray(body.lines)
    ? body.lines
    : Array.isArray(body.items)
      ? body.items
      : [];

  const userId = await getSessionUserId();

  try {
    const outcome = await withDbLock((db) => {
      const activeUser = resolveActiveUser(db, userId);
      const channel: SalesChannel = body.channel ?? "store1920.com";
      const created = createSalesOrder(
        db,
        channel === "store1920.com" ? "store1920.com" : channel === "mobile_app" ? "Store1920 App" : activeUser?.name ?? "store1920.com",
        {
          externalOrderNumber: body.externalOrderNumber || body.orderNumber,
          channel,
          customerName: String(body.customerName ?? ""),
          customerEmail: body.customerEmail,
          customerPhone: body.customerPhone,
          shippingAddress: body.shippingAddress,
          paymentStatus: body.paymentStatus,
          notes: body.notes,
          lines,
        },
      );
      return {
        db: created.db,
        result: {
          salesOrder: created.salesOrder,
          triggeredRequests: created.triggeredRequests,
          triggeredEscalations: created.triggeredEscalations,
          state: activeUser ? hydrateState(created.db, activeUser) : undefined,
        },
      };
    });
    return NextResponse.json(outcome, { status: 201 });
  } catch (error) {
    if (error instanceof WorkflowError) {
      return jsonError(error.message, error.status);
    }
    console.error("[webhook/store1920]", error);
    return jsonError(error instanceof Error ? error.message : "Could not process storefront order.", 500);
  }
}
