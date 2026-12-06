import { updateSalesOrderStatus } from "@/lib/server/sales-engine";
import { runAuthedMutation } from "@/lib/server/route-helper";
import type { SalesOrderStatus } from "@/lib/types";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as {
    status?: SalesOrderStatus;
    carrier?: string;
    trackingNumber?: string;
  };
  return runAuthedMutation((db, user) => ({
    db: updateSalesOrderStatus(db, user, {
      salesOrderId: id,
      status: (body.status ?? "packed") as SalesOrderStatus,
      carrier: body.carrier,
      trackingNumber: body.trackingNumber,
    }),
  }));
}
