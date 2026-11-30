"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Splash, cx } from "@/components/ui";
import { currentUser, isActivePath, navFor, ROLE_LABEL } from "@/lib/model";
import { useStore } from "@/lib/store";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { state, ready, dispatch } = useStore();
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (ready && !state?.session) router.replace("/login");
  }, [ready, state, router]);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  if (!ready || !state?.session) {
    return (
      <>
        <Splash />
        <div className="hidden" aria-hidden>
          {children}
        </div>
      </>
    );
  }
  const user = currentUser(state);
  if (!user) {
    return (
      <>
        <Splash />
        <div className="hidden" aria-hidden>
          {children}
        </div>
      </>
    );
  }
  const items = navFor(user.role);

  return (
    <div className="min-h-screen bg-bg">
      <header className="fixed inset-x-0 top-0 z-30 flex h-12 items-center justify-between border-b border-line bg-white px-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="rounded-md px-2 py-1 text-sm text-ink lg:hidden"
            onClick={() => setOpen(true)}
          >
            Menu
          </button>
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-accent text-xs font-semibold text-white">
            S
          </div>
          <p className="text-sm font-semibold">Store1920</p>
          <p className="hidden text-sm text-muted sm:block">{state.settings.warehouseName}</p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={user.id}
            aria-label="View as"
            onChange={(event) => dispatch({ type: "login", userId: event.target.value })}
            className="h-8 max-w-[210px] rounded-md border border-line bg-white px-2 text-xs text-ink outline-none"
          >
            {state.users
              .filter((item) => item.active)
              .map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} · {ROLE_LABEL[item.role]}
                </option>
              ))}
          </select>
          <button
            type="button"
            className="hidden text-xs text-muted hover:text-ink sm:inline"
            onClick={() => {
              if (!confirmReset) {
                setConfirmReset(true);
                return;
              }
              dispatch({ type: "reset" });
              setConfirmReset(false);
            }}
          >
            {confirmReset ? "Confirm reset" : "Reset data"}
          </button>
          <button type="button" className="text-xs text-muted hover:text-ink" onClick={() => dispatch({ type: "logout" })}>
            Sign out
          </button>
        </div>
      </header>
      {open ? (
        <button type="button" className="fixed inset-0 z-30 bg-[#1c2340]/30 lg:hidden" aria-label="Close menu" onClick={() => setOpen(false)} />
      ) : null}
      <aside
        className={cx(
          "fixed bottom-0 top-12 z-40 w-[220px] overflow-y-auto border-r border-line bg-white px-2 py-3 transition-transform lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <nav className="space-y-0.5">
          {items.map((item) => {
            const active = isActivePath(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cx(
                  "block rounded-md px-3 py-2 text-[13px]",
                  active ? "bg-[#e8f1ff] font-medium text-[#1b6de0]" : "text-ink hover:bg-[#f4f7fb]",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </aside>
      <main className="px-3 py-4 pt-16 lg:pl-[232px] lg:pr-5">{children}</main>
    </div>
  );
}
