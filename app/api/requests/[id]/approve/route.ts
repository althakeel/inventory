import { approveRequest } from "@/lib/server/engine";
import { runAuthedMutation } from "@/lib/server/route-helper";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as {
    approvedQuantity?: number;
    quotationId?: string;
    supplierId?: string;
    note?: string;
  };
  return runAuthedMutation((db, user) => ({
    db: approveRequest(db, user, {
      requestId: id,
      approvedQuantity: body.approvedQuantity !== undefined ? Number(body.approvedQuantity) : undefined,
      quotationId: body.quotationId,
      supplierId: body.supplierId,
      note: body.note,
    }),
  }));
}
