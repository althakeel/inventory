import { NextResponse } from "next/server";
import { clearSessionCookie, hydrateState } from "@/lib/server/auth";
import { readDb } from "@/lib/server/db";

export async function POST() {
  await clearSessionCookie();
  const db = await readDb();
  return NextResponse.json({ state: hydrateState(db, null) });
}
