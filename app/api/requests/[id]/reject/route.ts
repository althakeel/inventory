import { rejectRequest } from "@/lib/server/engine";
import { runAuthedMutation } from "@/lib/server/route-helper";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as { reason?: string };
  return runAuthedMutation((db, user) => ({
    db: rejectRequest(db, user, { requestId: id, reason: String(body.reason ?? "") }),
  }));
}
