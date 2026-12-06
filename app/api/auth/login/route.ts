import { NextResponse } from "next/server";
import { hydrateState, jsonError, setSessionCookie } from "@/lib/server/auth";
import { readDb } from "@/lib/server/db";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    userId?: string;
    email?: string;
    password?: string;
  };
  const db = await readDb();

  let user = null;
  if (body.userId) {
    user = db.users.find((u) => u.id === body.userId) ?? null;
  } else if (body.email) {
    const email = body.email.trim().toLowerCase();
    user = db.users.find((u) => u.email.toLowerCase() === email) ?? null;
    if (user) {
      const expected = user.password ?? "7433";
      if (!body.password || body.password.trim() !== expected) {
        return jsonError("Invalid password. Default password is 7433.", 401);
      }
    }
  }

  if (!user) return jsonError("No staff account matches that email.", 401);
  if (!user.active) return jsonError("This account is deactivated.", 403);

  await setSessionCookie(user.id);
  return NextResponse.json({ state: hydrateState(db, user) });
}
