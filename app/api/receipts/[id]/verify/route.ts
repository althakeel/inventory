import { verifyReceipt } from "@/lib/server/engine";
import { runAuthedMutation } from "@/lib/server/route-helper";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return runAuthedMutation((db, user) => ({
    db: verifyReceipt(db, user, id),
  }));
}
