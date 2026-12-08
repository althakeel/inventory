import { NextResponse } from "next/server";
import { getSessionUserId, hydrateState, resolveActiveUser } from "@/lib/server/auth";
import { readDb } from "@/lib/server/db";

export async function GET() {
  try {
    const db = await readDb();
    const userId = await getSessionUserId();
    const user = resolveActiveUser(db, userId);
    return NextResponse.json({ state: hydrateState(db, user) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load inventory.";
    console.error("GET /api/state failed", error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
