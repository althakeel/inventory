import { NextResponse } from "next/server";
import { getSessionUserId, hydrateState, jsonError, resolveActiveUser } from "@/lib/server/auth";
import { withDbLock } from "@/lib/server/db";
import { WorkflowError } from "@/lib/server/engine";
import type { State, User } from "@/lib/types";

type DbState = Omit<State, "session">;

export async function runAuthedMutation(
  handler: (db: DbState, user: User) => { db: DbState; extra?: Record<string, unknown> },
) {
  const userId = await getSessionUserId();
  if (!userId) return jsonError("Sign in required.", 401);

  try {
    const outcome = await withDbLock((db) => {
      const user = resolveActiveUser(db, userId);
      if (!user) throw new WorkflowError("Session expired or account deactivated.", 401);
      const { db: nextDb, extra } = handler(db, user);
      return {
        db: nextDb,
        result: { state: hydrateState(nextDb, user), ...(extra ?? {}) },
      };
    });
    return NextResponse.json(outcome);
  } catch (error) {
    if (error instanceof WorkflowError) {
      return jsonError(error.message, error.status);
    }
    return jsonError("Unexpected server error.", 500);
  }
}
