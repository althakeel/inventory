import { WorkflowError } from "@/lib/server/engine";
import { runAuthedMutation } from "@/lib/server/route-helper";
import { createOutOfStockEscalation } from "@/lib/server/workflow-engine";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    productId?: string;
    requestedQty?: number;
  };

  return runAuthedMutation((db, user) => {
    const product = db.products.find((p) => p.id === body.productId);
    if (!product) {
      throw new WorkflowError("Product not found.", 404);
    }
    const existing = db.escalations.find(
      (e) => e.status === "open" && e.productId === product.id,
    );
    if (existing) {
      throw new WorkflowError(`An open low-stock flow (${existing.id}) already exists for ${product.name}.`, 409);
    }
    const requestedQty = Math.max(
      1,
      Math.round(Number(body.requestedQty) || product.reorderQuantity || product.threshold || 20),
    );
    const { db: next, escalation } = createOutOfStockEscalation(db, {
      salesOrderId: "LOW-STOCK",
      externalOrderNumber: "LOW-STOCK",
      customerName: "Low Stock Alert",
      productId: product.id,
      productName: product.name,
      sku: product.sku,
      requestedQty,
      availableAtOrder: product.available,
      actorName: user.name,
    });
    return { db: next, data: { escalation } };
  });
}
