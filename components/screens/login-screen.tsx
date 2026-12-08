"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Splash } from "@/components/ui";
import { ROLE_LABEL, findDesignation } from "@/lib/model";
import { useStore } from "@/lib/store";

const STEPS = [
  { title: "Monitor stock", detail: "Selected products only · triggers below 20 units" },
  { title: "Manager review", detail: "Confirm business need & reorder quantity" },
  { title: "Accounts review", detail: "Verify quotation, price, currency, terms & budget" },
  { title: "Procurement", detail: "Confirm supplier & issue uniquely numbered PO" },
  { title: "Receive & inspect", detail: "Record delivered, accepted & rejected/damaged units" },
  { title: "Verify & update", detail: "Authorized verifier posts accepted stock only" },
];

const AVATAR_TONES = [
  "bg-[#408dfb] text-white",
  "bg-[#1f8a4c] text-white",
  "bg-[#b86e00] text-white",
  "bg-[#7c5cf0] text-white",
  "bg-[#0ea5e9] text-white",
  "bg-[#d14343] text-white",
];

function initials(name: string) {
  return name
    .split(" ")
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

const inputClass =
  "h-11 w-full rounded-xl border border-[#e4e8f0] bg-[#fafbfd] px-3.5 text-sm text-ink outline-none transition placeholder:text-[#9aa3b8] focus:border-accent focus:bg-white focus:ring-4 focus:ring-accent/15";

export function LoginScreen() {
  const { state, ready, busy, lastError, refresh, dispatch } = useStore();
  const router = useRouter();
  const [mode, setMode] = useState<"sign-in" | "reset">("sign-in");
  const [email, setEmail] = useState("lthakeel.com@gmail.com");
  const [password, setPassword] = useState("7433");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (ready && state?.session) router.replace("/dashboard");
  }, [ready, state, router]);

  if (!ready) return <Splash />;
  if (!state) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-bg px-6 text-center">
        <p className="text-sm font-medium text-ink">Could not load inventory.</p>
        {lastError ? <p className="max-w-md text-xs text-muted">{lastError}</p> : null}
        <button
          type="button"
          className="h-10 rounded-xl bg-ink px-4 text-sm font-medium text-white"
          onClick={() => void refresh()}
        >
          Try again
        </button>
      </div>
    );
  }

  async function signIn(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    const result = await dispatch({ type: "login", email, password });
    if (!result.ok) {
      setError(result.error || "Sign in failed.");
    }
  }

  function reset(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    const user = state?.users.find((item) => item.email.toLowerCase() === email.trim().toLowerCase());
    if (!user) {
      setError("No staff account uses that email.");
      return;
    }
    setNotice(`Password resets are not available yet. Ask an admin to reset the password for ${user.email}.`);
  }

  const activeUsers = state.users.filter((user) => user.active);

  return (
    <div className="grid min-h-screen bg-[#f4f6fa] lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <aside className="relative hidden overflow-hidden bg-[#141a33] p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-accent/30 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-40 -left-20 h-96 w-96 rounded-full bg-[#7c5cf0]/25 blur-3xl"
        />

        <div className="relative flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-sm font-semibold text-white shadow-lg shadow-accent/30">
            S
          </div>
          <div>
            <p className="text-sm font-semibold">Store1920 ERP</p>
            <p className="text-xs text-white/60">Purchase & Inventory · Workflow v1.3</p>
          </div>
        </div>

        <div className="relative">
          <p className="mb-3 text-[11px] font-medium uppercase tracking-[0.2em] text-accent">Controlled 6-stage flow</p>
          <h1 className="max-w-md text-4xl font-semibold leading-[1.12] tracking-tight">
            Identify low stock, approve, receive, and verify.
          </h1>

          <ol className="mt-10 space-y-0">
            {STEPS.map((step, index) => {
              const last = index === STEPS.length - 1;
              return (
                <li key={step.title} className="relative flex gap-4 pb-5 last:pb-0">
                  {!last ? (
                    <span aria-hidden className="absolute left-[15px] top-8 h-[calc(100%-2rem)] w-px bg-white/15" />
                  ) : null}
                  <span
                    className={
                      index === 0
                        ? "relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-white shadow-lg shadow-accent/40"
                        : "relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/20 bg-[#141a33] text-xs font-medium text-white/80"
                    }
                  >
                    {index + 1}
                  </span>
                  <span className="pt-0.5">
                    <span className="block text-sm font-medium text-white">{step.title}</span>
                    <span className="block text-xs text-white/60">{step.detail}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        </div>

        <p className="relative text-xs text-white/50">
          Approvals must happen inside the ERP. Only verified accepted units increase sellable stock.
        </p>
      </aside>

      <main className="flex items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-[430px]">
          <div className="mb-6 flex items-center gap-3 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#141a33] text-sm font-semibold text-white">
              S
            </div>
            <div>
              <p className="text-sm font-semibold">Store1920 ERP</p>
              <p className="text-xs text-muted">Purchase & Inventory · Workflow v1.3</p>
            </div>
          </div>

          <div className="rounded-3xl bg-white p-7 shadow-[0_24px_60px_-24px_rgba(20,26,51,0.28)] ring-1 ring-black/5">
            <h2 className="text-2xl font-semibold tracking-tight">
              {mode === "sign-in" ? "Sign in to ERP" : "Reset password"}
            </h2>
            <p className="mt-1.5 text-sm text-muted">
              {mode === "sign-in"
                ? "Use a staff email or pick a role below to test the full workflow."
                : "Enter the staff email that should receive a reset link."}
            </p>

            <form className="mt-6 space-y-4" onSubmit={mode === "sign-in" ? signIn : reset}>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium uppercase tracking-[0.12em] text-muted">Email</span>
                <input
                  className={inputClass}
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </label>

              {mode === "sign-in" ? (
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium uppercase tracking-[0.12em] text-muted">
                    Password
                  </span>
                  <input
                    className={inputClass}
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                  <span className="mt-1.5 block text-xs text-muted">Default password is 7433 (users can change it later).</span>
                </label>
              ) : null}

              {error ? <p className="rounded-lg bg-[#fdecec] px-3 py-2 text-sm text-bad">{error}</p> : null}
              {notice ? <p className="rounded-lg bg-[#e8f6ee] px-3 py-2 text-sm text-good">{notice}</p> : null}

              <button
                type="submit"
                disabled={busy}
                className="h-11 w-full rounded-xl bg-ink text-sm font-medium text-white transition hover:bg-[#2a3358] disabled:opacity-50"
              >
                {busy ? "Signing in…" : mode === "sign-in" ? "Sign in" : "Send reset link"}
              </button>
            </form>

            <div className="mt-4 flex justify-center">
              <button
                type="button"
                className="text-sm font-medium text-accent hover:underline"
                onClick={() => {
                  setMode(mode === "sign-in" ? "reset" : "sign-in");
                  setError("");
                  setNotice("");
                }}
              >
                {mode === "sign-in" ? "Forgot password?" : "Back to sign in"}
              </button>
            </div>
          </div>

          {mode === "sign-in" ? (
            <div className="mt-6">
              <div className="mb-3 flex items-center gap-3">
                <span className="h-px flex-1 bg-line" />
                <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted">Quick role sign-in</p>
                <span className="h-px flex-1 bg-line" />
              </div>
              <div className="grid gap-2">
                {activeUsers.map((user, index) => (
                  <button
                    key={user.id}
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setEmail(user.email);
                      setPassword("");
                      setError("");
                      void dispatch({ type: "login", userId: user.id });
                    }}
                    className="group flex items-center gap-3 rounded-2xl border border-transparent bg-white px-3.5 py-2.5 text-left shadow-sm ring-1 ring-black/5 transition hover:-translate-y-px hover:shadow-md disabled:opacity-50"
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                        AVATAR_TONES[index % AVATAR_TONES.length]
                      }`}
                    >
                      {initials(user.name)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{user.name}</span>
                      <span className="block truncate text-xs text-muted">{user.email}</span>
                    </span>
                    <span className="rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-medium text-[#1b6de0]">
                      {findDesignation(state, user.designationId)?.name ?? ROLE_LABEL[user.role]}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </main>
    </div>
  );
}
