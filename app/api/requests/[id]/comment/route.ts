import { addRequestComment } from "@/lib/server/engine";
import { runAuthedMutation } from "@/lib/server/route-helper";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as { text?: string };
  return runAuthedMutation((db, user) => ({
    db: addRequestComment(db, user, { requestId: id, text: String(body.text ?? "") }),
  }));
}
