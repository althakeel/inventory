"use client";

import { useState } from "react";
import { Badge, Button, Dialog, Field, fieldClass } from "@/components/ui";
import { ROLE_LABEL, allows, currentUser } from "@/lib/model";
import { useStore } from "@/lib/store";
import type { Role } from "@/lib/types";

const ROLES: Role[] = ["warehouse", "manager", "accounts", "procurement", "admin"];

export function AdminScreen() {
  const { state, dispatch } = useStore();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("warehouse");
  const [warehouseName, setWarehouseName] = useState("");
  const [threshold, setThreshold] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  if (!state) return null;
  const user = currentUser(state);
  if (!user || !allows(user.role, "admin")) {
    return <p className="text-sm text-muted">Administration is limited to the administrator.</p>;
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="rounded-md border border-line bg-white">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h1 className="text-base font-semibold">Staff</h1>
          <Button type="button" onClick={() => { setOpen(true); setError(""); }}>
            Add staff
          </Button>
        </div>
        <ul>
          {state.users.map((member) => (
            <li key={member.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 first:border-t-0">
              <div>
                <p className="text-sm font-medium">{member.name}</p>
                <p className="text-xs text-muted">{member.email}</p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  className={`${fieldClass} w-36`}
                  value={member.role}
                  disabled={member.id === user.id}
                  onChange={(event) =>
                    dispatch({
                      type: "saveUser",
                      user: { id: member.id, name: member.name, email: member.email, role: event.target.value as Role },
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
                  disabled={member.id === user.id}
                  onClick={() => dispatch({ type: "setUserActive", userId: member.id, active: !member.active })}
                >
                  {member.active ? "Deactivate" : "Activate"}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </section>
      <section className="rounded-md border border-line bg-white p-4">
        <h2 className="text-base font-semibold">Inventory settings</h2>
        <p className="mt-1 text-sm text-muted">The default threshold is the point where a product becomes low stock.</p>
        <form
          className="mt-4 space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            const nextThreshold = Number(threshold || state.settings.defaultThreshold);
            if (!Number.isInteger(nextThreshold) || nextThreshold < 1) {
              setError("Threshold must be a whole number.");
              return;
            }
            dispatch({
              type: "updateSettings",
              warehouseName: warehouseName || state.settings.warehouseName,
              defaultThreshold: nextThreshold,
            });
            setMessage("Settings saved.");
            setError("");
          }}
        >
          <Field label="Warehouse name">
            <input className={fieldClass} value={warehouseName || state.settings.warehouseName} onChange={(event) => setWarehouseName(event.target.value)} />
          </Field>
          <Field label="Default threshold">
            <input className={fieldClass} value={threshold || String(state.settings.defaultThreshold)} onChange={(event) => setThreshold(event.target.value)} />
          </Field>
          {error ? <p className="text-sm text-bad">{error}</p> : null}
          {message ? <p className="text-sm text-good">{message}</p> : null}
          <div className="flex flex-wrap gap-2">
            <Button type="submit">Save settings</Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                dispatch({ type: "applyThreshold" });
                setMessage("Threshold applied to every product. New requests were created where stock is now under it.");
              }}
            >
              Apply to every product
            </Button>
          </div>
        </form>
      </section>
      <Dialog open={open} title="Add staff" onClose={() => setOpen(false)}>
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (!name.trim() || !email.trim()) {
              setError("Name and email are required.");
              return;
            }
            dispatch({ type: "saveUser", user: { name, email, role } });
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
          <Field label="Role">
            <select className={fieldClass} value={role} onChange={(event) => setRole(event.target.value as Role)}>
              {ROLES.map((item) => (
                <option key={item} value={item}>
                  {ROLE_LABEL[item]}
                </option>
              ))}
            </select>
          </Field>
          {error ? <p className="text-sm text-bad">{error}</p> : null}
          <Button type="submit">Add staff</Button>
        </form>
      </Dialog>
    </div>
  );
}
