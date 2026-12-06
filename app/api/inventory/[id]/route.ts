import { updateProductConfig } from "@/lib/server/engine";
import { runAuthedMutation } from "@/lib/server/route-helper";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as {
    monitored?: boolean;
    threshold?: number;
    reorderQuantity?: number;
  };
  return runAuthedMutation((db, user) => ({
    db: updateProductConfig(db, user, {
      productId: id,
      monitored: body.monitored,
      threshold: body.threshold !== undefined ? Number(body.threshold) : undefined,
      reorderQuantity: body.reorderQuantity !== undefined ? Number(body.reorderQuantity) : undefined,
    }),
  }));
}
