import { saveQuotation } from "@/lib/server/engine";
import { runAuthedMutation } from "@/lib/server/route-helper";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    reference?: string;
    supplierId?: string;
    productId?: string;
    unitPrice?: number;
    currency?: string;
    paymentTerms?: string;
    validUntil?: string;
  };
  return runAuthedMutation((db, user) => ({
    db: saveQuotation(db, user, {
      reference: String(body.reference ?? ""),
      supplierId: String(body.supplierId ?? ""),
      productId: String(body.productId ?? ""),
      unitPrice: Number(body.unitPrice),
      currency: String(body.currency ?? "AED"),
      paymentTerms: String(body.paymentTerms ?? "Net 30"),
      validUntil: String(body.validUntil ?? "2026-12-31"),
    }),
  }));
}
