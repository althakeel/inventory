import { NextResponse } from "next/server";
import { getSessionUserId, hydrateState, resolveActiveUser } from "@/lib/server/auth";
import { resetDb } from "@/lib/server/db";

export async function POST() {
  const db = await resetDb();
  const userId = await getSessionUserId();
  const user = resolveActiveUser(db, userId);
  return NextResponse.json({ state: hydrateState(db, user) });
}
