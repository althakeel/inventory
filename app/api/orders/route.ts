import { createOrder } from "@/lib/server/engine";
import { runAuthedMutation } from "@/lib/server/route-helper";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    supplierId?: string;
    expectedDelivery?: string;
    quotationRef?: string;
    currency?: string;
    paymentTerms?: string;
    notes?: string;
    lines?: { productId: string; requestId: string; quantity: number; unitPrice: number }[];
  };
  return runAuthedMutation((db, user) => {
    const outcome = createOrder(db, user, {
      supplierId: String(body.supplierId ?? ""),
      expectedDelivery: String(body.expectedDelivery ?? ""),
      quotationRef: body.quotationRef,
      currency: body.currency,
      paymentTerms: body.paymentTerms,
      notes: String(body.notes ?? ""),
      lines: Array.isArray(body.lines) ? body.lines : [],
    });
    return { db: outcome.db, extra: { order: outcome.order } };
  });
}
