import { recordDelivery } from "@/lib/server/engine";
import { runAuthedMutation } from "@/lib/server/route-helper";
import type { ReceiptLine } from "@/lib/types";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    orderId?: string;
    deliveryNoteRef?: string;
    documentName?: string;
    receivedDate?: string;
    discrepancyReason?: string;
    note?: string;
    lines?: ReceiptLine[];
  };
  return runAuthedMutation((db, user) => {
    const outcome = recordDelivery(db, user, {
      orderId: String(body.orderId ?? ""),
      deliveryNoteRef: String(body.deliveryNoteRef ?? ""),
      documentName: body.documentName,
      receivedDate: body.receivedDate,
      discrepancyReason: body.discrepancyReason,
      note: body.note,
      lines: Array.isArray(body.lines) ? body.lines : [],
    });
    return { db: outcome.db, extra: { receipt: outcome.receipt } };
  });
}
