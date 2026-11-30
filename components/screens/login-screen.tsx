"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, Field, Splash, fieldClass } from "@/components/ui";
import { ROLE_LABEL } from "@/lib/model";
import { useStore } from "@/lib/store";

const STEPS = [
  "Stock falls below 20",
  "A purchase request is created",
  "Manager approves, then Accounts",
  "Procurement places the order",
  "Warehouse verifies the delivery before stock increases",
];

export function LoginScreen() {
  const { state, ready, dispatch } = useStore();
  const router = useRouter();
  const [mode, setMode] = useState<"sign-in" | "reset">("sign-in");
  const [email, setEmail] = useState("omar@store1920.com");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (ready && state?.session) router.replace("/dashboard");
  }, [ready, state, router]);

  if (!ready || !state) return <Splash />;

  function signIn(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    const user = state?.users.find((item) => item.email.toLowerCase() === email.trim().toLowerCase());
    if (!user) {
      setError("No staff account uses that email.");
      return;
    }
    if (!user.active) {
      setError("This account is deactivated.");
      return;
    }
    if (!password.trim()) {
      setError("Enter any password. This demo does not check it.");
      return;
    }
    dispatch({ type: "login", userId: user.id });
  }

  function reset(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    const user = state?.users.find((item) => item.email.toLowerCase() === email.trim().toLowerCase());
    if (!user) {
      setError("No staff account uses that email.");
      return;
    }
    setNotice(`If this were live, a reset link would go to ${user.email}. This demo keeps the same sign-in.`);
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <section className="hidden flex-col justify-between border-r border-line bg-white px-10 py-12 lg:flex">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-md bg-accent text-sm font-semibold text-white">S</div>
            <div>
              <p className="text-sm font-semibold">Store1920</p>
              <p className="text-xs text-muted">Inventory</p>
            </div>
          </div>
          <h1 className="mt-16 max-w-sm text-4xl font-semibold tracking-tight">
            Stock, approvals, and receiving in one place.
          </h1>
          <ol className="mt-8 space-y-3 text-sm text-ink">
            {STEPS.map((step, index) => (
              <li key={step} className="flex gap-3">
                <span className="mt-0.5 font-mono text-xs text-accent">{index + 1}</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </div>
        <p className="text-xs text-muted">Sample warehouse data stays in this browser.</p>
      </section>
      <section className="flex items-center justify-center px-5 py-12">
        <div className="w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <p className="text-sm font-semibold">Store1920 Inventory</p>
            <p className="text-sm text-muted">Sample warehouse data stays in this browser.</p>
          </div>
          <h2 className="text-2xl font-semibold tracking-tight">
            {mode === "sign-in" ? "Sign in" : "Reset password"}
          </h2>
          <p className="mt-1 text-sm text-muted">
            {mode === "sign-in"
              ? "Use a staff email. Any password works in this demo."
              : "Enter the staff email that should receive a reset link."}
          </p>
          <form className="mt-6 space-y-4" onSubmit={mode === "sign-in" ? signIn : reset}>
            <Field label="Email">
              <input
                className={fieldClass}
                type="email"
                autoComplete="username"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </Field>
            {mode === "sign-in" ? (
              <Field label="Password" hint="Any non-empty password is accepted.">
                <input
                  className={fieldClass}
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </Field>
            ) : null}
            {error ? <p className="text-sm text-bad">{error}</p> : null}
            {notice ? <p className="text-sm text-good">{notice}</p> : null}
            <Button type="submit" className="w-full">
              {mode === "sign-in" ? "Sign in" : "Send reset link"}
            </Button>
          </form>
          <button
            type="button"
            className="mt-4 text-sm text-muted hover:text-ink"
            onClick={() => {
              setMode(mode === "sign-in" ? "reset" : "sign-in");
              setError("");
              setNotice("");
            }}
          >
            {mode === "sign-in" ? "Forgot password?" : "Back to sign in"}
          </button>
          <div className="mt-8">
            <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted">Demo staff</p>
            <div className="mt-3 grid gap-2">
              {state.users.filter((user) => user.active).map((user) => (
                <button
                  key={user.id}
                  type="button"
                  onClick={() => {
                    setEmail(user.email);
                    setPassword("demo");
                    setError("");
                    dispatch({ type: "login", userId: user.id });
                  }}
                  className="flex items-center justify-between rounded-xl border border-line bg-card px-3 py-2.5 text-left hover:border-ink"
                >
                  <span>
                    <span className="block text-sm font-medium">{user.name}</span>
                    <span className="block text-xs text-muted">{user.email}</span>
                  </span>
                  <span className="text-xs text-muted">{ROLE_LABEL[user.role]}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
