import { setUserActive } from "@/lib/server/engine";
import { runAuthedMutation } from "@/lib/server/route-helper";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as { active?: boolean };
  return runAuthedMutation((db, user) => ({
    db: setUserActive(db, user, id, Boolean(body.active)),
  }));
}
