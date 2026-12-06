import { createManualRequest } from "@/lib/server/engine";
import { runAuthedMutation } from "@/lib/server/route-helper";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    productId?: string;
    quantity?: number;
    comment?: string;
  };
  return runAuthedMutation((db, user) => {
    const outcome = createManualRequest(db, user, {
      productId: String(body.productId ?? ""),
      quantity: Number(body.quantity),
      comment: body.comment,
    });
    return { db: outcome.db, extra: { request: outcome.request } };
  });
}
