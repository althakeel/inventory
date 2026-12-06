"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Splash, cx } from "@/components/ui";
import {
  approvalQueue,
  canActOnEscalation,
  canVerifyReceipt,
  currentUser,
  findDesignation,
  isActivePath,
  navFor,
  ROLE_LABEL,
  type NavItem,
} from "@/lib/model";
import { useStore } from "@/lib/store";

const GROUP_LABELS: { key: NavItem["group"]; label: string }[] = [
  { key: "main", label: "Home" },
  { key: "inventory", label: "Inventory" },
  { key: "sales", label: "Sales" },
  { key: "purchases", label: "Purchases" },
  { key: "reports", label: "Reports" },
  { key: "system", label: "System" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { state, ready, busy, lastError, clearError, dispatch } = useStore();
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!userMenuOpen) return;
    function onPointerDown(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setUserMenuOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [userMenuOpen]);

  useEffect(() => {
    if (ready && !state?.session) router.replace("/login");
  }, [ready, state, router]);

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

  const items = navFor(user.role, user.designationId);
  const myDesignation = findDesignation(state, user.designationId)?.name ?? ROLE_LABEL[user.role];
  const pendingSales = state.salesOrders.filter((so) => so.status === "confirmed" || so.status === "out_of_stock_hold").length;
  const pendingEscalations = state.escalations.filter((e) => canActOnEscalation(user, e, state.workflowSteps)).length;
  const pendingApprovals = approvalQueue(state, user.role).length;
  const pendingVerify = state.receipts.filter((r) => canVerifyReceipt(user, r)).length;
  const failedAlerts = state.notifications.filter((n) => n.status === "failed").length;

  function badgeFor(href: string) {
    if (href === "/sales-orders" && pendingSales > 0) return { count: pendingSales, tone: "bg-[#34c38f] text-[#141a33]" };
    if (href === "/escalations" && pendingEscalations > 0) return { count: pendingEscalations, tone: "bg-[#ef5b5b] text-white" };
    if (href === "/approvals" && pendingApprovals > 0) return { count: pendingApprovals, tone: "bg-[#f5a524] text-[#141a33]" };
    if (href === "/receiving" && pendingVerify > 0) return { count: pendingVerify, tone: "bg-[#408dfb] text-white" };
    if (href === "/notifications" && failedAlerts > 0) return { count: failedAlerts, tone: "bg-[#ef5b5b] text-white" };
    return null;
  }

  return (
    <div className="min-h-screen bg-[#f4f6fa]">
      <header className="fixed inset-x-0 top-0 z-30 flex h-14 items-center justify-between border-b border-[#e7ebf2] bg-white/95 px-4 backdrop-blur">
        <div className="flex items-center gap-3">
          <button
            type="button"
            className="rounded-lg border border-line px-2.5 py-1 text-xs font-medium text-ink lg:hidden"
            onClick={() => setOpen(true)}
          >
            Menu
          </button>
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#141a33] text-xs font-semibold text-white">
              S
            </div>
            <div>
              <p className="text-sm font-semibold leading-none text-ink">Store1920 ERP</p>
              <p className="mt-0.5 hidden text-[11px] text-muted sm:block">{state.settings.warehouseName}</p>
            </div>
          </Link>
        </div>

        <div className="flex items-center gap-2">
          {busy ? (
            <span className="hidden items-center gap-1.5 rounded-full bg-[#eef5ff] px-2.5 py-1 text-[11px] font-medium text-[#1b6de0] sm:inline-flex">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
              Saving…
            </span>
          ) : null}

          <Link
            href="/notifications"
            title="Notifications"
            className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-transparent text-muted transition hover:border-[#e4e8f0] hover:bg-[#f7f8fb] hover:text-ink"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.73 21a2 2 0 0 1-3.46 0" />
            </svg>
            {failedAlerts > 0 || pendingEscalations > 0 ? (
              <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#ef5b5b] ring-2 ring-white" />
            ) : null}
          </Link>

          <div ref={menuRef} className="relative">
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={userMenuOpen}
              onClick={() => setUserMenuOpen((prev) => !prev)}
              className="flex items-center gap-2.5 rounded-xl border border-[#e6eaf2] bg-white py-1 pl-1.5 pr-2.5 text-left shadow-[0_1px_2px_rgba(20,26,51,0.04)] transition hover:border-[#cfd6e4] hover:bg-[#fafbfd]"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#141a33] to-[#2c3a6e] text-[11px] font-semibold text-white">
                {user.name
                  .split(" ")
                  .slice(0, 2)
                  .map((p) => p[0])
                  .join("")
                  .toUpperCase()}
              </span>
              <span className="hidden leading-tight sm:block">
                <span className="block max-w-[120px] truncate text-xs font-semibold text-ink">{user.name}</span>
                <span className="block max-w-[120px] truncate text-[10px] font-medium text-muted">{myDesignation}</span>
              </span>
              <svg
                width="13"
                height="13"
                viewBox="0 0 12 12"
                fill="none"
                aria-hidden
                className={cx("text-muted transition-transform", userMenuOpen ? "rotate-180" : "")}
              >
                <path d="M2.5 4.5L6 8L9.5 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>

            {userMenuOpen ? (
              <div
                role="listbox"
                aria-label="Account and team switcher"
                className="absolute right-0 top-12 z-50 w-[300px] overflow-hidden rounded-2xl border border-[#e4e8f0] bg-white shadow-[0_20px_50px_-14px_rgba(20,26,51,0.28)]"
              >
                <div className="border-b border-[#eef1f7] bg-[#f9fafc] px-4 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
                    <span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-semibold text-[#1b6de0]">
                      {myDesignation}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-muted">{user.email}</p>
                </div>

                <div className="px-3.5 pb-1 pt-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">Switch team member</p>
                </div>
                <div className="max-h-[280px] overflow-y-auto px-1.5 pb-1.5">
                  {state.users
                    .filter((item) => item.active)
                    .map((item) => {
                      const active = item.id === user.id;
                      const desName = findDesignation(state, item.designationId)?.name ?? ROLE_LABEL[item.role];
                      const ini = item.name
                        .split(" ")
                        .slice(0, 2)
                        .map((p) => p[0])
                        .join("")
                        .toUpperCase();
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="option"
                          aria-selected={active}
                          onClick={() => {
                            setUserMenuOpen(false);
                            if (!active) void dispatch({ type: "login", userId: item.id });
                          }}
                          className={cx(
                            "flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left transition",
                            active ? "bg-[#eef5ff] text-ink" : "hover:bg-[#f6f8fc]",
                          )}
                        >
                          <span
                            className={cx(
                              "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[10px] font-semibold",
                              active ? "bg-accent text-white" : "bg-[#eef1f7] text-ink",
                            )}
                          >
                            {ini}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-xs font-semibold text-ink">{item.name}</span>
                            <span className="block truncate text-[11px] text-muted">{desName}</span>
                          </span>
                          {active ? (
                            <span className="text-xs font-bold text-accent" aria-hidden>
                              ✓
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-[#eef1f7] bg-[#fafbfd] px-3 py-2">
                  <button
                    type="button"
                    className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted transition hover:bg-[#eef1f7] hover:text-ink"
                    onClick={() => {
                      if (!confirmReset) {
                        setConfirmReset(true);
                        return;
                      }
                      void dispatch({ type: "reset" });
                      setConfirmReset(false);
                      setUserMenuOpen(false);
                    }}
                  >
                    {confirmReset ? "Confirm: erase all data?" : "Reset all data"}
                  </button>
                  <button
                    type="button"
                    className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-bad transition hover:bg-[#fdecec]"
                    onClick={() => {
                      setUserMenuOpen(false);
                      void dispatch({ type: "logout" });
                    }}
                  >
                    Sign out
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      {open ? (
        <button
          type="button"
          className="fixed inset-0 z-30 bg-[#141a33]/40 lg:hidden"
          aria-label="Close menu"
          onClick={() => setOpen(false)}
        />
      ) : null}

      <aside
        className={cx(
          "fixed bottom-0 top-14 z-40 flex w-[236px] flex-col justify-between overflow-y-auto bg-[#141a33] px-3 py-4 text-white transition-transform lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="space-y-4">
          {GROUP_LABELS.map((group) => {
            const groupItems = items.filter((item) => item.group === group.key);
            if (!groupItems.length) return null;
            return (
              <div key={group.key}>
                <p className="mb-1.5 px-3 text-[10px] font-medium uppercase tracking-[0.18em] text-white/45">
                  {group.label}
                </p>
                <nav className="space-y-0.5">
                  {groupItems.map((item) => {
                    const active = isActivePath(pathname, item.href);
                    const badge = badgeFor(item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setOpen(false)}
                        className={cx(
                          "flex items-center justify-between rounded-xl px-3 py-2 text-[13px] transition",
                          active
                            ? "bg-accent font-medium text-white shadow-sm shadow-accent/30"
                            : "text-white/75 hover:bg-white/10 hover:text-white",
                        )}
                      >
                        <span>{item.label}</span>
                        {badge ? (
                          <span className={cx("rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums", badge.tone)}>
                            {badge.count}
                          </span>
                        ) : null}
                      </Link>
                    );
                  })}
                </nav>
              </div>
            );
          })}
        </div>

        <div className="mt-6 rounded-2xl bg-white/5 p-3 text-xs text-white/70">
          <p className="font-medium text-white">{user.name}</p>
          <p className="mt-0.5 text-[11px] text-white/55">{myDesignation}</p>
          <p className="mt-2 text-[11px] text-white/45">
            store1920.com orders sync live into Sales Orders &amp; Out-of-Stock Flow.
          </p>
        </div>
      </aside>

      <main className="px-4 py-5 pt-[76px] lg:pl-[260px] lg:pr-7">
        {lastError ? (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-[#f6c1c1] bg-[#fdecec] px-4 py-3 text-sm text-bad">
            <span>{lastError}</span>
            <button type="button" onClick={clearError} className="text-xs font-semibold underline">
              Dismiss
            </button>
          </div>
        ) : null}
        {children}
      </main>
    </div>
  );
}
