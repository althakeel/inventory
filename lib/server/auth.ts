import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { State, User } from "@/lib/types";

export const SESSION_COOKIE = "store1920_session";

export async function getSessionUserId(): Promise<string | null> {
  const store = await cookies();
  const value = store.get(SESSION_COOKIE)?.value;
  return value && value.trim() ? value.trim() : null;
}

export async function setSessionCookie(userId: string) {
  const store = await cookies();
  store.set(SESSION_COOKIE, userId, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });
}

export async function clearSessionCookie() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

export function resolveActiveUser(db: Omit<State, "session">, userId: string | null): User | null {
  if (!userId) return null;
  return db.users.find((u) => u.id === userId && u.active) ?? null;
}

export function hydrateState(db: Omit<State, "session">, user: User | null): State {
  return {
    ...db,
    session: user ? { userId: user.id } : null,
  };
}

export function jsonError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}
