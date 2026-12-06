import { runAuthedMutation } from "@/lib/server/route-helper";
import { actOnEscalation } from "@/lib/server/workflow-engine";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as {
    decision?: "forward" | "resolve" | "send_back";
    note?: string;
    proposedProduct?: string;
    proposedSupplier?: string;
    proposedCost?: string;
    approvedQuantity?: number;
    quotationRef?: string;
    quotationAmount?: string;
    paymentMethod?: string;
    paymentReference?: string;
    paymentReceiptName?: string;
    paymentReceiptDataUrl?: string;
  };
  return runAuthedMutation((db, user) => ({
    db: actOnEscalation(db, user, {
      escalationId: id,
      decision: body.decision ?? "forward",
      note: body.note,
      proposedProduct: body.proposedProduct,
      proposedSupplier: body.proposedSupplier,
      proposedCost: body.proposedCost,
      approvedQuantity: body.approvedQuantity,
      quotationRef: body.quotationRef,
      quotationAmount: body.quotationAmount,
      paymentMethod: body.paymentMethod,
      paymentReference: body.paymentReference,
      paymentReceiptName: body.paymentReceiptName,
      paymentReceiptDataUrl: body.paymentReceiptDataUrl,
    }),
  }));
}
