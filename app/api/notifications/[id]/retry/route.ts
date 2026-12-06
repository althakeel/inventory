import { retryNotification } from "@/lib/server/engine";
import { runAuthedMutation } from "@/lib/server/route-helper";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return runAuthedMutation((db, user) => ({
    db: retryNotification(db, user, id),
  }));
}
