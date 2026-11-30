"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Badge,
  Button,
  Dialog,
  Field,
  PageHeader,
  Panel,
  fieldClass,
} from "@/components/ui";
import { formatWhen } from "@/lib/format";
import {
  REQUEST_META,
  allows,
  canDecide,
  currentUser,
  findProduct,
  findSupplier,
} from "@/lib/model";
import { useStore } from "@/lib/store";

export function RequestScreen({ id }: { id: string }) {
  const { state, dispatch } = useStore();
  const [comment, setComment] = useState("");
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  if (!state) return null;
  const user = currentUser(state);
  const request = state.requests.find((item) => item.id === id);
  if (!user || !request) {
    return <PageHeader title="Request not found" description="That purchase request is not in the sample data." />;
  }
  const product = findProduct(state, request.productId);
  const supplier = product ? findSupplier(state, product.supplierId) : undefined;
  const meta = REQUEST_META[request.status];
  const canAct = canDecide(user.role, request.status);
  const canOrder = allows(user.role, "order") && request.status === "approved" && !request.orderId;

  return (
    <div>
      <PageHeader
        eyebrow="Purchase request"
        title={request.id}
        description={product ? `${product.name} · ${product.sku}` : request.productId}
        actions={
          <>
            <Badge tone={meta.tone}>{meta.label}</Badge>
            <Link href="/purchase-requests" className="text-sm font-medium text-accent">
              All requests
            </Link>
          </>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-4">
          <Panel title="Request">
            <dl className="grid gap-4 p-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs uppercase tracking-[0.14em] text-muted">Quantity</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums">
                  {request.quantity} {product?.unit}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-[0.14em] text-muted">Source</dt>
                <dd className="mt-1 capitalize">{request.source}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-[0.14em] text-muted">Created</dt>
                <dd className="mt-1">{formatWhen(request.createdAt)}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-[0.14em] text-muted">Created by</dt>
                <dd className="mt-1">{request.createdBy}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-[0.14em] text-muted">Supplier</dt>
                <dd className="mt-1">{supplier?.name ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-[0.14em] text-muted">Available now</dt>
                <dd className="mt-1 tabular-nums">{product?.available ?? "—"}</dd>
              </div>
            </dl>
            {request.rejectionReason ? (
              <div className="mx-4 mb-4 rounded-xl bg-[#f8e4e1] px-3 py-2 text-sm text-bad">
                Rejection reason: {request.rejectionReason}
              </div>
            ) : null}
            {product ? (
              <div className="border-t border-line px-4 py-3">
                <Link href={`/inventory/${product.id}`} className="text-sm font-medium text-accent">
                  Open product
                </Link>
                {request.orderId ? (
                  <Link href={`/purchase-orders/${request.orderId}`} className="ml-4 text-sm font-medium text-accent">
                    Open {request.orderId}
                  </Link>
                ) : null}
              </div>
            ) : null}
          </Panel>
          <Panel title="Comments">
            <ul>
              {request.comments.length === 0 ? (
                <li className="px-4 py-4 text-sm text-muted">No comments yet.</li>
              ) : (
                request.comments.map((item) => (
                  <li key={item.id} className="border-t border-line px-4 py-3 first:border-t-0">
                    <p className="text-sm">{item.text}</p>
                    <p className="mt-1 text-xs text-muted">
                      {item.author} · {formatWhen(item.at)}
                    </p>
                  </li>
                ))
              )}
            </ul>
            <form
              className="space-y-3 border-t border-line p-4"
              onSubmit={(event) => {
                event.preventDefault();
                if (!comment.trim()) return;
                dispatch({ type: "comment", requestId: request.id, text: comment });
                setComment("");
              }}
            >
              <Field label="Add a comment">
                <textarea className={`${fieldClass} h-20 py-2`} value={comment} onChange={(event) => setComment(event.target.value)} />
              </Field>
              <Button type="submit" variant="secondary">
                Add comment
              </Button>
            </form>
          </Panel>
        </div>
        <div className="space-y-4">
          {canAct ? (
            <Panel title="Your decision">
              <div className="space-y-3 p-4">
                <p className="text-sm text-muted">
                  {request.status === "pending_manager"
                    ? "Manager approval sends this request to Accounts."
                    : "Accounts approval sends this request to procurement."}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" onClick={() => dispatch({ type: "approve", requestId: request.id })}>
                    Approve
                  </Button>
                  <Button type="button" variant="danger" onClick={() => setRejectOpen(true)}>
                    Reject
                  </Button>
                </div>
              </div>
            </Panel>
          ) : null}
          {canOrder ? (
            <Panel title="Ready to order">
              <div className="p-4">
                <p className="text-sm text-muted">Both approvals are done. Create the purchase order next.</p>
                <Link
                  href={`/purchase-orders/new?request=${request.id}`}
                  className="mt-3 inline-flex h-10 items-center rounded-lg bg-accent px-3.5 text-sm font-medium text-white"
                >
                  Create order
                </Link>
              </div>
            </Panel>
          ) : null}
          <Panel title="History">
            <ol className="space-y-4 p-4">
              {[...request.history].reverse().map((event) => (
                <li key={event.id} className="border-l-2 border-line pl-3">
                  <p className="text-sm font-medium">{event.action}</p>
                  {event.detail ? <p className="text-sm text-muted">{event.detail}</p> : null}
                  <p className="text-xs text-muted">
                    {event.actor} · {formatWhen(event.at)}
                  </p>
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      </div>
      <Dialog open={rejectOpen} title="Reject request" onClose={() => setRejectOpen(false)}>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!reason.trim()) {
              setError("A rejection needs a reason.");
              return;
            }
            dispatch({ type: "reject", requestId: request.id, reason });
            setRejectOpen(false);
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
