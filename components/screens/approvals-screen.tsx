"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge, Button, Dialog, Field, PageHeader, Panel, fieldClass } from "@/components/ui";
import { formatWhen } from "@/lib/format";
import { REQUEST_META, canDecide, currentUser, findProduct } from "@/lib/model";
import { useStore } from "@/lib/store";

export function ApprovalsScreen() {
  const { state, dispatch } = useStore();
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  if (!state) return null;
  const user = currentUser(state);
  if (!user) return null;

  const queue = state.requests
    .filter((request) => canDecide(user.role, request.status))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const groups =
    user.role === "admin"
      ? [
          { title: "Waiting on Manager", items: queue.filter((request) => request.status === "pending_manager") },
          { title: "Waiting on Accounts", items: queue.filter((request) => request.status === "pending_accounts") },
        ]
      : [{ title: "Waiting on you", items: queue }];

  return (
    <div>
      <PageHeader
        eyebrow={user.role === "accounts" ? "Accounts" : user.role === "admin" ? "All queues" : "Manager"}
        title="My approvals"
        description="Manager approval comes first. Accounts approval is what lets procurement create the order. A rejection stays on the request with its reason."
      />
      {note ? <p className="mb-4 text-sm text-good">{note}</p> : null}
      <div className="space-y-6">
        {groups.map((group) => (
          <section key={group.title}>
            <h2 className="mb-3 text-sm font-semibold">{group.title}</h2>
            {group.items.length === 0 ? (
              <Panel>
                <p className="p-4 text-sm text-muted">Nothing in this queue.</p>
              </Panel>
            ) : (
              <div className="grid gap-3">
                {group.items.map((request) => {
                  const product = findProduct(state, request.productId);
                  const meta = REQUEST_META[request.status];
                  const latest = request.comments[request.comments.length - 1];
                  return (
                    <article key={request.id} className="rounded-2xl border border-line bg-card p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <Link href={`/purchase-requests/${request.id}`} className="text-base font-semibold hover:underline">
                            {product?.name ?? request.productId}
                          </Link>
                          <p className="mt-1 text-sm text-muted">
                            {request.id} · {request.quantity} {product?.unit} · {product?.sku} · {request.source}
                          </p>
                          <p className="mt-1 text-xs text-muted">
                            {request.createdBy} · {formatWhen(request.createdAt)}
                          </p>
                        </div>
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                      </div>
                      {latest ? (
                        <p className="mt-3 rounded-xl bg-[#faf7f1] px-3 py-2 text-sm text-muted">
                          {latest.author}: {latest.text}
                        </p>
                      ) : null}
                      <div className="mt-4 flex flex-wrap gap-2">
                        <Button
                          type="button"
                          onClick={() => {
                            dispatch({ type: "approve", requestId: request.id });
                            setNote(
                              request.status === "pending_manager"
                                ? `${request.id} sent to Accounts.`
                                : `${request.id} approved for procurement.`,
                            );
                          }}
                        >
                          Approve
                        </Button>
                        <Button type="button" variant="danger" onClick={() => { setRejectId(request.id); setReason(""); setError(""); }}>
                          Reject
                        </Button>
                        <Link href={`/purchase-requests/${request.id}`} className="inline-flex h-10 items-center px-2 text-sm font-medium text-accent">
                          Details
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        ))}
      </div>
      <Dialog open={Boolean(rejectId)} title="Reject request" onClose={() => setRejectId(null)}>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!rejectId || !reason.trim()) {
              setError("A rejection needs a reason.");
              return;
            }
            dispatch({ type: "reject", requestId: rejectId, reason });
            setNote(`${rejectId} rejected.`);
            setRejectId(null);
          }}
        >
          <Field label="Reason">
            <textarea className={`${fieldClass} h-24 py-2`} value={reason} onChange={(event) => setReason(event.target.value)} />
          </Field>
          {error ? <p className="text-sm text-bad">{error}</p> : null}
          <Button type="submit" variant="danger">
            Reject request
          </Button>
        </form>
      </Dialog>
    </div>
  );
}
