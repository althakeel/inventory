import { adjustStock } from "@/lib/server/engine";
import { runAuthedMutation } from "@/lib/server/route-helper";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as { delta?: number; note?: string };
  return runAuthedMutation((db, user) => ({
    db: adjustStock(db, user, {
      productId: id,
      delta: Number(body.delta),
      note: String(body.note ?? ""),
    }),
  }));
}
