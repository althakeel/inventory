import { NextResponse } from "next/server";
import { readDb } from "@/lib/server/db";
import { createSalesOrder } from "@/lib/server/sales-engine";
import { runAuthedMutation } from "@/lib/server/route-helper";
import type { PaymentStatus, SalesChannel } from "@/lib/types";

export async function GET() {
  const db = await readDb();
  return NextResponse.json({ salesOrders: db.salesOrders });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    externalOrderNumber?: string;
    channel?: SalesChannel;
    customerName?: string;
    customerEmail?: string;
    customerPhone?: string;
    shippingAddress?: string;
    paymentStatus?: PaymentStatus;
    notes?: string;
    lines?: { productId?: string; sku?: string; quantity: number; unitPrice?: number }[];
  };
  return runAuthedMutation((db, user) => {
    const channel: SalesChannel = body.channel ?? "store1920.com";
    const actor = channel === "store1920.com" ? "store1920.com" : channel === "mobile_app" ? "Store1920 App" : user.name;
    const outcome = createSalesOrder(db, actor, {
      externalOrderNumber: body.externalOrderNumber,
      channel,
      customerName: String(body.customerName ?? ""),
      customerEmail: body.customerEmail,
      customerPhone: body.customerPhone,
      shippingAddress: body.shippingAddress,
      paymentStatus: body.paymentStatus,
      notes: body.notes,
      lines: Array.isArray(body.lines) ? body.lines : [],
    });
    return {
      db: outcome.db,
      extra: {
        salesOrder: outcome.salesOrder,
        triggeredRequests: outcome.triggeredRequests,
        triggeredEscalations: outcome.triggeredEscalations,
      },
    };
  });
}
