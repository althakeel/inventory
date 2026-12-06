import { saveUser } from "@/lib/server/engine";
import { runAuthedMutation } from "@/lib/server/route-helper";
import type { Role } from "@/lib/types";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    id?: string;
    name?: string;
    email?: string;
    role?: Role;
    designationId?: string;
  };
  return runAuthedMutation((db, user) => ({
    db: saveUser(db, user, {
      id: body.id,
      name: String(body.name ?? ""),
      email: String(body.email ?? ""),
      role: (body.role ?? "warehouse") as Role,
      designationId: body.designationId,
    }),
  }));
}
