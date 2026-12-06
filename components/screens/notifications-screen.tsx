"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge, Button, PageHeader, Panel } from "@/components/ui";
import { formatWhen } from "@/lib/format";
import { useStore } from "@/lib/store";

const TRIGGER_LABEL: Record<string, string> = {
  new_request: "New purchase request",
  manager_approved: "Manager approval",
  accounts_approved: "Accounts approval",
  po_issued: "PO issued",
  rejected: "Rejection",
  discrepancy: "Delivery discrepancy",
  receipt_verified: "Verified receipt",
};

export function NotificationsScreen() {
  const { state, dispatch, busy } = useStore();
  const [tab, setTab] = useState<"notifications" | "activity">("notifications");
  const [channel, setChannel] = useState<"all" | "email" | "whatsapp" | "failed">("all");

  if (!state) return null;

  const notifications = state.notifications.filter((item) => {
    if (channel === "email") return item.channel === "email";
    if (channel === "whatsapp") return item.channel === "whatsapp";
    if (channel === "failed") return item.status === "failed";
    return true;
  });

  const failedCount = state.notifications.filter((n) => n.status === "failed").length;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Dashboard & notifications"
        title="Alerts & audit history"
        description="Email and WhatsApp notifications link directly to ERP records. Opening a link never approves a purchase — decisions happen inside the ERP."
        actions={
          <div className="inline-flex rounded-full bg-[#e9edf5] p-1">
            <button
              type="button"
              onClick={() => setTab("notifications")}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium ${tab === "notifications" ? "bg-white text-ink shadow-sm" : "text-muted"}`}
            >
              Notifications ({state.notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("activity")}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium ${tab === "activity" ? "bg-white text-ink shadow-sm" : "text-muted"}`}
            >
              Audit history ({state.activity.length})
            </button>
          </div>
        }
      />

      {tab === "notifications" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ["all", "All"],
                  ["email", "Email"],
                  ["whatsapp", "WhatsApp"],
                  ["failed", `Failed (${failedCount})`],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setChannel(id)}
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    channel === id ? "bg-[#141a33] text-white" : "bg-white text-muted ring-1 ring-black/5 hover:text-ink"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted">
              CC list: {state.settings.emailCc.length ? state.settings.emailCc.join(", ") : "None"} · WhatsApp:{" "}
              {state.settings.whatsappEnabled ? "Enabled" : "Disabled"}
            </p>
          </div>

          <div className="space-y-3">
            {notifications.length === 0 ? (
              <Panel>
                <p className="p-6 text-sm text-muted">No notifications in this filter.</p>
              </Panel>
            ) : (
              notifications.map((item) => (
                <article
                  key={item.id}
                  className="rounded-2xl border border-line bg-white p-4 shadow-[0_6px_20px_-14px_rgba(20,26,51,0.18)]"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={item.channel === "email" ? "info" : "good"}>
                          {item.channel === "email" ? "Email" : "WhatsApp"}
                        </Badge>
                        <Badge tone="neutral">{TRIGGER_LABEL[item.trigger] ?? item.trigger}</Badge>
                        <Badge tone={item.status === "sent" ? "good" : "bad"}>
                          {item.status === "sent" ? "Sent" : "Failed"}
                        </Badge>
                        <span className="text-xs text-muted">{formatWhen(item.at)}</span>
                      </div>
                      <h2 className="mt-2 text-sm font-semibold text-ink">{item.subject}</h2>
                      <p className="mt-1 text-sm text-muted">{item.body}</p>
                      <p className="mt-2 text-xs text-muted">
                        To: <span className="text-ink">{item.recipients.join(", ")}</span>
                        {item.cc.length ? (
                          <>
                            {" "}
                            · CC: <span className="text-ink">{item.cc.join(", ")}</span>
                          </>
                        ) : null}
                      </p>
                      {item.error ? (
                        <p className="mt-2 rounded-lg bg-[#fdecec] px-3 py-1.5 text-xs text-bad">{item.error}</p>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-2">
                      <Link
                        href={item.href}
                        className="inline-flex h-8 items-center rounded-md border border-line bg-white px-3 text-xs font-medium text-ink hover:bg-[#f5f8fc]"
                      >
                        Open record
                      </Link>
                      {item.status === "failed" ? (
                        <Button
                          type="button"
                          disabled={busy}
                          onClick={() => void dispatch({ type: "retryNotification", notificationId: item.id })}
                        >
                          Retry send
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </article>
              ))
            )}
          </div>
        </div>
      ) : (
        <Panel title="Complete audit trail">
          <ul>
            {state.activity.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 first:border-t-0"
              >
                <div>
                  <p className="text-sm text-ink">{entry.text}</p>
                  <p className="mt-0.5 text-xs text-muted">
                    {entry.actor} · {formatWhen(entry.at)}
                  </p>
                </div>
                <Link href={entry.href} className="text-xs font-medium text-accent hover:underline">
                  View record
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}
