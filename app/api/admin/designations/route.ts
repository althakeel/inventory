import { runAuthedMutation } from "@/lib/server/route-helper";
import { deleteDesignation, saveDesignation } from "@/lib/server/workflow-engine";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    id?: string;
    name?: string;
    description?: string;
  };
  return runAuthedMutation((db, user) => ({
    db: saveDesignation(db, user, {
      id: body.id,
      name: String(body.name ?? ""),
      description: body.description,
    }),
  }));
}

export async function DELETE(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { id?: string };
  return runAuthedMutation((db, user) => ({
    db: deleteDesignation(db, user, String(body.id ?? "")),
  }));
}
