import { NextResponse } from "next/server";
import { getSessionUserId, hydrateState, resolveActiveUser } from "@/lib/server/auth";
import { readDb } from "@/lib/server/db";

export async function GET() {
  const db = await readDb();
  const userId = await getSessionUserId();
  const user = resolveActiveUser(db, userId);
  return NextResponse.json({ state: hydrateState(db, user) });
}
