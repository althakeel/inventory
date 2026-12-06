"use client";

import { useState } from "react";
import { Badge, Button, Dialog, Field, cx, fieldClass } from "@/components/ui";
import { ROLE_LABEL, allows, currentUser, findDesignation } from "@/lib/model";
import { useStore } from "@/lib/store";
import type { Role, WorkflowStep } from "@/lib/types";

const ROLES: Role[] = ["warehouse", "verifier", "manager", "accounts", "procurement", "admin"];

function departmentTone(code?: string) {
  switch (code) {
    case "CUSTOMER_SUPPORT":
      return "bg-[#e8f2ff] text-[#175cd3] ring-[#bfd9ff]";
    case "OPERATION":
      return "bg-[#eef2ff] text-[#3538cd] ring-[#c7d2fe]";
    case "PROCUREMENT":
      return "bg-[#fff4e0] text-[#9a5b00] ring-[#fde2b3]";
    case "MARKETING":
    case "MARKETING_MGMT":
      return "bg-[#f5ebff] text-[#6941c6] ring-[#e4ccff]";
    case "ACCOUNTS":
      return "bg-[#e6f7ee] text-[#186a42] ring-[#b7ebc9]";
    case "GM":
      return "bg-[#fdecec] text-[#b42318] ring-[#f9c6c6]";
    case "IT_SUPPORT":
      return "bg-[#e6f7fa] text-[#0e7490] ring-[#bae6fd]";
    default:
      return "bg-[#f1f3f8] text-[#344054] ring-[#dde2ec]";
  }
}

export function AdminScreen() {
  const { state, dispatch, busy } = useStore();
  const [tab, setTab] = useState<"workflow" | "designations" | "staff" | "settings">("workflow");

  // Staff modal
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("warehouse");
  const [designationId, setDesignationId] = useState("DES-CS");

  // Designation modal
  const [desOpen, setDesOpen] = useState(false);
  const [desName, setDesName] = useState("");
  const [desDesc, setDesDesc] = useState("");

  // Workflow editor state
  const [draftSteps, setDraftSteps] = useState<WorkflowStep[] | null>(null);
  const [editingStepId, setEditingStepId] = useState<string | null>(null);

  // Settings
  const [warehouseName, setWarehouseName] = useState("");
  const [threshold, setThreshold] = useState("");
  const [emailCc, setEmailCc] = useState("");
  const [escalationHours, setEscalationHours] = useState("");

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  if (!state) return null;
  const user = currentUser(state);
  if (!user || !allows(user.role, "admin")) {
    return <p className="text-sm text-muted">Administration is limited to Super Admin.</p>;
  }

  const steps = draftSteps ?? state.workflowSteps;
  const hasUnsaved = draftSteps !== null;

  function updateStep(index: number, patch: Partial<WorkflowStep>) {
    const next = steps.map((s, idx) => (idx === index ? { ...s, ...patch } : s));
    setDraftSteps(next);
  }

  function moveStep(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= steps.length) return;
    const next = [...steps];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setDraftSteps(next);
  }

  function addStep(insertAt?: number) {
    const defaultDes = state?.designations[1]?.id ?? state?.designations[0]?.id ?? "DES-OPS";
    const id = `WF-${Date.now().toString(36)}`;
    const newStep: WorkflowStep = {
      id,
      title: "New Approval Step",
      designationId: defaultDes,
      actionLabel: "Approve & Forward",
      canResolve: false,
      requiresProductDetails: false,
      requiresPaymentRef: false,
      description: "Review and forward to the next department.",
    };
    const next = [...steps];
    if (typeof insertAt === "number") {
      next.splice(insertAt, 0, newStep);
    } else {
      next.push(newStep);
    }
    setDraftSteps(next);
    setEditingStepId(id);
  }

  function removeStep(index: number) {
    if (steps.length <= 1) return;
    const removed = steps[index];
    setDraftSteps(steps.filter((_, idx) => idx !== index));
    if (editingStepId === removed?.id) setEditingStepId(null);
  }

  async function saveWorkflow() {
    setError("");
    setMessage("");
    const result = await dispatch({ type: "saveWorkflow", steps });
    if (!result.ok) {
      setError(result.error || "Could not save workflow.");
      return;
    }
    setDraftSteps(null);
    setEditingStepId(null);
    setMessage("Workflow flow saved. All departments now follow this sequence.");
  }

  return (
    <div className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-accent">Super Admin Control</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">Administration</h1>
          <p className="mt-1 text-sm text-muted">
            Manage company designations, assign staff, and customize the out-of-stock approval flow.
          </p>
        </div>
        <div className="inline-flex max-w-full flex-wrap gap-1 rounded-2xl bg-[#e9edf5] p-1">
          {(
            [
              ["workflow", `Workflow Flow (${steps.length})`],
              ["designations", `Designations (${state.designations.length})`],
              ["staff", `Staff (${state.users.length})`],
              ["settings", "ERP & Alerts"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                setError("");
                setMessage("");
              }}
              className={cx(
                "rounded-xl px-3.5 py-1.5 text-xs font-medium transition",
                tab === id ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {message ? (
        <div className="flex items-center justify-between rounded-2xl border border-[#b7ebc9] bg-[#e6f7ee] px-4 py-3 text-sm text-[#186a42]">
          <span>{message}</span>
          <button type="button" className="text-xs font-semibold underline" onClick={() => setMessage("")}>
            Dismiss
          </button>
        </div>
      ) : null}
      {error ? (
        <div className="rounded-2xl border border-[#f9c6c6] bg-[#fdecec] px-4 py-3 text-sm text-bad">{error}</div>
      ) : null}

      {tab === "workflow" ? (
        <section className="min-w-0 space-y-5">
          {/* Visual Flow Overview Card */}
          <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-black/5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-ink">Out-of-Stock &amp; New Product Approval Flow</h2>
                <p className="mt-0.5 text-xs text-muted">
                  Click any step below to edit its department, rules, or order. Changes take effect once you save.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" variant="secondary" onClick={() => addStep()}>
                  + Add step
                </Button>
                {hasUnsaved ? (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      setDraftSteps(null);
                      setEditingStepId(null);
                    }}
                  >
                    Discard
                  </Button>
                ) : null}
                <Button type="button" disabled={busy || !hasUnsaved} onClick={() => void saveWorkflow()}>
                  {busy ? "Saving…" : hasUnsaved ? "Save changes" : "Saved"}
                </Button>
              </div>
            </div>

            {/* Interactive horizontal map */}
            <div className="mt-4 rounded-2xl bg-[#f7f8fb] p-3.5">
              <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
                Live route preview ({steps.length} stages)
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                {steps.map((step, idx) => {
                  const des = findDesignation(state, step.designationId);
                  const active = editingStepId === step.id;
                  return (
                    <div key={step.id} className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingStepId(active ? null : step.id)}
                        className={cx(
                          "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 transition",
                          active
                            ? "bg-[#141a33] text-white ring-[#141a33] shadow-sm"
                            : cx(departmentTone(des?.code), "hover:brightness-95"),
                        )}
                      >
                        <span
                          className={cx(
                            "flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold",
                            active ? "bg-white/20 text-white" : "bg-white/80 text-ink",
                          )}
                        >
                          {idx + 1}
                        </span>
                        <span>{des?.name ?? step.designationId}</span>
                      </button>
                      {idx < steps.length - 1 ? (
                        <span className="text-xs text-[#9aa3b8]" aria-hidden>
                          →
                        </span>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Unsaved sticky callout */}
          {hasUnsaved ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#bfd9ff] bg-[#eef5ff] px-4 py-3 text-xs text-[#175cd3]">
              <span className="font-medium">
                You have unsaved workflow changes. Click <strong>Save changes</strong> to apply them across all departments.
              </span>
              <div className="flex items-center gap-2">
                <Button type="button" variant="secondary" onClick={() => setDraftSteps(null)}>
                  Discard
                </Button>
                <Button type="button" disabled={busy} onClick={() => void saveWorkflow()}>
                  {busy ? "Saving…" : "Save changes"}
                </Button>
              </div>
            </div>
          ) : null}

          {/* Clean Timeline Step Cards */}
          <div className="space-y-2.5">
            {steps.map((step, index) => {
              const des = findDesignation(state, step.designationId);
              const isEditing = editingStepId === step.id;
              const isLast = index === steps.length - 1;
              return (
                <div key={step.id} className="relative">
                  <div
                    className={cx(
                      "rounded-2xl bg-white transition ring-1",
                      isEditing
                        ? "shadow-md ring-accent/40"
                        : "shadow-[0_2px_10px_-6px_rgba(20,26,51,0.12)] ring-black/5 hover:ring-black/15",
                    )}
                  >
                    {/* Compact Summary Row — never clips */}
                    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:flex-nowrap">
                      <button
                        type="button"
                        onClick={() => setEditingStepId(isEditing ? null : step.id)}
                        className="flex min-w-0 flex-1 items-start gap-3 text-left"
                      >
                        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#141a33] text-xs font-semibold text-white">
                          {index + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={cx(
                                "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1",
                                departmentTone(des?.code),
                              )}
                            >
                              {des?.name ?? step.designationId}
                            </span>
                            <span className="truncate text-sm font-semibold text-ink">{step.title}</span>
                          </div>
                          <p className="mt-1 line-clamp-1 text-xs text-muted">{step.description}</p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="rounded-md bg-[#f3f5f9] px-2 py-0.5 font-medium text-ink">
                              Button: {step.actionLabel}
                            </span>
                            {step.canResolve ? (
                              <span className="rounded-md bg-[#e6f7ee] px-2 py-0.5 font-medium text-[#186a42]">
                                Can resolve directly
                              </span>
                            ) : null}
                            {step.requiresProductDetails ? (
                              <span className="rounded-md bg-[#fff4e0] px-2 py-0.5 font-medium text-[#9a5b00]">
                                Collects product details
                              </span>
                            ) : null}
                            {step.requiresPaymentRef ? (
                              <span className="rounded-md bg-[#eef2ff] px-2 py-0.5 font-medium text-[#3538cd]">
                                Requires payment ref
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </button>

                      {/* Compact action toolbar */}
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          title="Move step up"
                          disabled={index === 0}
                          onClick={() => moveStep(index, -1)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-white text-xs text-ink hover:bg-[#f5f8fc] disabled:opacity-35"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          title="Move step down"
                          disabled={isLast}
                          onClick={() => moveStep(index, 1)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-white text-xs text-ink hover:bg-[#f5f8fc] disabled:opacity-35"
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingStepId(isEditing ? null : step.id)}
                          className={cx(
                            "h-8 rounded-lg px-3 text-xs font-medium transition",
                            isEditing
                              ? "bg-[#141a33] text-white"
                              : "border border-line bg-white text-ink hover:bg-[#f5f8fc]",
                          )}
                        >
                          {isEditing ? "Done" : "Edit"}
                        </button>
                        <button
                          type="button"
                          title="Remove step"
                          disabled={steps.length <= 1}
                          onClick={() => removeStep(index)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-transparent text-sm text-muted hover:border-[#f9c6c6] hover:bg-[#fdecec] hover:text-bad disabled:opacity-30"
                        >
                          ×
                        </button>
                      </div>
                    </div>

                    {/* Expanded Clean Editor Drawer */}
                    {isEditing ? (
                      <div className="border-t border-line bg-[#fafbfd] p-4 sm:p-5">
                        <div className="grid gap-3.5 sm:grid-cols-2">
                          <Field label="Assigned department / designation">
                            <select
                              className={fieldClass}
                              value={step.designationId}
                              onChange={(e) => updateStep(index, { designationId: e.target.value })}
                            >
                              {state.designations.map((d) => (
                                <option key={d.id} value={d.id}>
                                  {d.name}
                                </option>
                              ))}
                            </select>
                          </Field>
                          <Field label="Step title">
                            <input
                              className={fieldClass}
                              value={step.title}
                              onChange={(e) => updateStep(index, { title: e.target.value })}
                            />
                          </Field>
                          <Field label="Action button label" hint="Shown to this department when forwarding.">
                            <input
                              className={fieldClass}
                              value={step.actionLabel}
                              onChange={(e) => updateStep(index, { actionLabel: e.target.value })}
                            />
                          </Field>
                          <Field label="Instructions for this department">
                            <input
                              className={fieldClass}
                              value={step.description}
                              onChange={(e) => updateStep(index, { description: e.target.value })}
                            />
                          </Field>
                        </div>

                        <div className="mt-4">
                          <p className="mb-2 text-xs font-medium text-muted">Step options</p>
                          <div className="grid gap-2 sm:grid-cols-3">
                            <label
                              className={cx(
                                "flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs transition",
                                step.canResolve
                                  ? "border-[#b7ebc9] bg-[#e6f7ee]/60 text-[#186a42]"
                                  : "border-line bg-white text-ink",
                              )}
                            >
                              <input
                                type="checkbox"
                                className="mt-0.5"
                                checked={Boolean(step.canResolve)}
                                onChange={(e) => updateStep(index, { canResolve: e.target.checked })}
                              />
                              <span>
                                <strong className="block">Can resolve directly</strong>
                                <span className="text-[11px] opacity-75">Allow closing the case here</span>
                              </span>
                            </label>

                            <label
                              className={cx(
                                "flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs transition",
                                step.requiresProductDetails
                                  ? "border-[#fde2b3] bg-[#fff4e0]/60 text-[#9a5b00]"
                                  : "border-line bg-white text-ink",
                              )}
                            >
                              <input
                                type="checkbox"
                                className="mt-0.5"
                                checked={Boolean(step.requiresProductDetails)}
                                onChange={(e) => updateStep(index, { requiresProductDetails: e.target.checked })}
                              />
                              <span>
                                <strong className="block">Product details</strong>
                                <span className="text-[11px] opacity-75">Ask for product, supplier &amp; cost</span>
                              </span>
                            </label>

                            <label
                              className={cx(
                                "flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs transition",
                                step.requiresPaymentRef
                                  ? "border-[#c7d2fe] bg-[#eef2ff]/60 text-[#3538cd]"
                                  : "border-line bg-white text-ink",
                              )}
                            >
                              <input
                                type="checkbox"
                                className="mt-0.5"
                                checked={Boolean(step.requiresPaymentRef)}
                                onChange={(e) => updateStep(index, { requiresPaymentRef: e.target.checked })}
                              />
                              <span>
                                <strong className="block">Payment reference</strong>
                                <span className="text-[11px] opacity-75">Require transfer / payment ID</span>
                              </span>
                            </label>
                          </div>
                        </div>

                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                          <button
                            type="button"
                            onClick={() => addStep(index + 1)}
                            className="text-xs font-medium text-accent hover:underline"
                          >
                            + Insert a new step after Step {index + 1}
                          </button>
                          <Button type="button" variant="secondary" onClick={() => setEditingStepId(null)}>
                            Done editing
                          </Button>
                        </div>
                      </div>
                    ) : null}
                  </div>

                  {!isLast ? (
                    <div className="flex justify-center py-0.5" aria-hidden>
                      <span className="h-3 w-0.5 rounded-full bg-[#d3dae6]" />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {tab === "designations" ? (
        <section className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-black/5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
            <div>
              <h2 className="text-base font-semibold text-ink">Company Designations</h2>
              <p className="mt-0.5 text-xs text-muted">
                IT Support, Procurement, Accounts, Marketing, Marketing Management, Customer Support, Operation, GM — plus any custom designations Super Admin creates.
              </p>
            </div>
            <Button
              type="button"
              onClick={() => {
                setDesName("");
                setDesDesc("");
                setError("");
                setDesOpen(true);
              }}
            >
              + Add new designation
            </Button>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {state.designations.map((des) => {
              const memberCount = state.users.filter((u) => u.designationId === des.id).length;
              return (
                <div key={des.id} className="flex flex-col justify-between rounded-2xl border border-line bg-[#fafbfd] p-4">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={cx(
                          "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1",
                          departmentTone(des.code),
                        )}
                      >
                        {des.name}
                      </span>
                      <Badge tone={des.system ? "info" : "good"}>{memberCount} staff</Badge>
                    </div>
                    <p className="mt-2.5 text-xs text-muted">{des.description}</p>
                  </div>
                  {!des.system ? (
                    <div className="mt-3 pt-2">
                      <Button
                        type="button"
                        variant="danger"
                        disabled={busy}
                        onClick={async () => {
                          setError("");
                          const res = await dispatch({ type: "deleteDesignation", id: des.id });
                          if (!res.ok) setError(res.error || "Could not remove designation.");
                        }}
                      >
                        Remove
                      </Button>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {tab === "staff" ? (
        <section className="rounded-3xl bg-white shadow-sm ring-1 ring-black/5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
            <div>
              <h2 className="text-base font-semibold">Staff, Designations &amp; Permissions</h2>
              <p className="text-xs text-muted">Super Admin assigns each person&apos;s designation and ERP access level.</p>
            </div>
            <Button
              type="button"
              onClick={() => {
                setOpen(true);
                setError("");
              }}
            >
              + Add staff
            </Button>
          </div>
          <ul>
            {state.users.map((member) => (
              <li
                key={member.id}
                className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3.5 first:border-t-0"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">{member.name}</p>
                  <p className="text-xs text-muted">{member.email}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    className={`${fieldClass} w-44`}
                    aria-label={`Designation for ${member.name}`}
                    value={member.designationId}
                    disabled={busy}
                    onChange={(event) =>
                      void dispatch({
                        type: "saveUser",
                        user: {
                          id: member.id,
                          name: member.name,
                          email: member.email,
                          role: member.role,
                          designationId: event.target.value,
                        },
                      })
                    }
                  >
                    {state.designations.map((des) => (
                      <option key={des.id} value={des.id}>
                        {des.name}
                      </option>
                    ))}
                  </select>
                  <select
                    className={`${fieldClass} w-40`}
                    aria-label={`Role for ${member.name}`}
                    value={member.role}
                    disabled={member.id === user.id || busy}
                    onChange={(event) =>
                      void dispatch({
                        type: "saveUser",
                        user: {
                          id: member.id,
                          name: member.name,
                          email: member.email,
                          role: event.target.value as Role,
                          designationId: member.designationId,
                        },
                      })
                    }
                  >
                    {ROLES.map((item) => (
                      <option key={item} value={item}>
                        {ROLE_LABEL[item]}
                      </option>
                    ))}
                  </select>
                  {member.active ? <Badge tone="good">Active</Badge> : <Badge tone="neutral">Inactive</Badge>}
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={member.id === user.id || busy}
                    onClick={() => void dispatch({ type: "setUserActive", userId: member.id, active: !member.active })}
                  >
                    {member.active ? "Deactivate" : "Activate"}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {tab === "settings" ? (
        <section className="max-w-2xl rounded-3xl bg-white p-6 shadow-sm ring-1 ring-black/5">
          <h2 className="text-base font-semibold">ERP &amp; notification settings</h2>
          <p className="mt-1 text-sm text-muted">
            Configure default stock trigger threshold, email CC list, WhatsApp notifications, and approval escalation time.
          </p>
          <form
            className="mt-4 space-y-3"
            onSubmit={async (event) => {
              event.preventDefault();
              setError("");
              setMessage("");
              const nextThreshold = Number(threshold || state.settings.defaultThreshold);
              const nextCc = (emailCc || state.settings.emailCc.join(", "))
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean);
              const result = await dispatch({
                type: "updateSettings",
                warehouseName: warehouseName || state.settings.warehouseName,
                defaultThreshold: nextThreshold,
                emailCc: nextCc,
                escalationHours: Number(escalationHours || state.settings.escalationHours),
              });
              if (!result.ok) {
                setError(result.error || "Could not save settings.");
                return;
              }
              setMessage("Settings saved on server.");
            }}
          >
            <Field label="Warehouse name">
              <input className={fieldClass} value={warehouseName || state.settings.warehouseName} onChange={(event) => setWarehouseName(event.target.value)} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Default low-stock threshold" hint="Trigger fires strictly below this count.">
                <input className={fieldClass} value={threshold || String(state.settings.defaultThreshold)} onChange={(event) => setThreshold(event.target.value)} />
              </Field>
              <Field label="Approval escalation (hours)">
                <input className={fieldClass} value={escalationHours || String(state.settings.escalationHours)} onChange={(event) => setEscalationHours(event.target.value)} />
              </Field>
            </div>
            <Field label="Email CC recipients" hint="Comma-separated email addresses included on workflow alerts.">
              <input
                className={fieldClass}
                value={emailCc || state.settings.emailCc.join(", ")}
                onChange={(event) => setEmailCc(event.target.value)}
              />
            </Field>

            <div className="flex flex-wrap gap-4 pt-1 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={state.settings.whatsappEnabled}
                  onChange={(event) =>
                    void dispatch({
                      type: "updateSettings",
                      warehouseName: state.settings.warehouseName,
                      defaultThreshold: state.settings.defaultThreshold,
                      whatsappEnabled: event.target.checked,
                    })
                  }
                />
                WhatsApp notifications enabled
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={state.settings.supplierNotifications}
                  onChange={(event) =>
                    void dispatch({
                      type: "updateSettings",
                      warehouseName: state.settings.warehouseName,
                      defaultThreshold: state.settings.defaultThreshold,
                      supplierNotifications: event.target.checked,
                    })
                  }
                />
                Send PO alerts to supplier email
              </label>
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              <Button type="submit" disabled={busy}>
                Save settings
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={async () => {
                  setError("");
                  const result = await dispatch({ type: "applyThreshold" });
                  if (result.ok) {
                    setMessage("Threshold applied to every product and low-stock evaluator ran for monitored items.");
                  }
                }}
              >
                Apply threshold &amp; evaluate monitored stock
              </Button>
            </div>
          </form>
        </section>
      ) : null}

      <Dialog open={open} title="Add staff member" onClose={() => setOpen(false)}>
        <form
          className="space-y-3"
          onSubmit={async (event) => {
            event.preventDefault();
            setError("");
            const result = await dispatch({
              type: "saveUser",
              user: { name, email, role, designationId },
            });
            if (!result.ok) {
              setError(result.error || "Could not add staff member.");
              return;
            }
            setOpen(false);
            setName("");
            setEmail("");
          }}
        >
          <Field label="Name">
            <input className={fieldClass} value={name} onChange={(event) => setName(event.target.value)} />
          </Field>
          <Field label="Email">
            <input className={fieldClass} type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
          </Field>
          <Field label="Designation">
            <select className={fieldClass} value={designationId} onChange={(event) => setDesignationId(event.target.value)}>
              {state.designations.map((des) => (
                <option key={des.id} value={des.id}>
                  {des.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="System permission role">
            <select className={fieldClass} value={role} onChange={(event) => setRole(event.target.value as Role)}>
              {ROLES.map((item) => (
                <option key={item} value={item}>
                  {ROLE_LABEL[item]}
                </option>
              ))}
            </select>
          </Field>
          <Button type="submit" disabled={busy}>
            Add staff
          </Button>
        </form>
      </Dialog>

      <Dialog open={desOpen} title="Add new designation" onClose={() => setDesOpen(false)}>
        <form
          className="space-y-3"
          onSubmit={async (event) => {
            event.preventDefault();
            setError("");
            const result = await dispatch({
              type: "saveDesignation",
              name: desName,
              description: desDesc,
            });
            if (!result.ok) {
              setError(result.error || "Could not add designation.");
              return;
            }
            setDesOpen(false);
            setMessage(`Added designation "${desName}". You can now assign staff and add it to the workflow flow.`);
          }}
        >
          <Field label="Designation name">
            <input className={fieldClass} value={desName} onChange={(e) => setDesName(e.target.value)} placeholder="e.g. Logistics, Legal, Quality Control" />
          </Field>
          <Field label="Description">
            <input className={fieldClass} value={desDesc} onChange={(e) => setDesDesc(e.target.value)} placeholder="What this designation handles in the workflow" />
          </Field>
          <Button type="submit" disabled={busy}>
            Create designation
          </Button>
        </form>
      </Dialog>
    </div>
  );
}
