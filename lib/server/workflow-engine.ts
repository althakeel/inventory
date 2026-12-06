import { nextCode } from "@/lib/model";
import { WorkflowError } from "@/lib/server/engine";
import type {
  Designation,
  EscalationCase,
  EscalationEvent,
  NotificationRecord,
  State,
  User,
  WorkflowStep,
} from "@/lib/types";

type DbState = Omit<State, "session">;

function uid(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}

function nowIso() {
  return new Date().toISOString();
}

function isSuperAdmin(user: User) {
  return user.role === "admin" || user.designationId === "DES-ADMIN";
}

function designationName(db: DbState, id: string) {
  return db.designations.find((d) => d.id === id)?.name ?? id;
}

function notifyDesignation(
  db: DbState,
  input: {
    designationId: string;
    subject: string;
    body: string;
    href: string;
  },
): DbState {
  const recipients = db.users
    .filter((u) => u.active && (u.designationId === input.designationId || u.designationId === "DES-ADMIN"))
    .map((u) => u.email);
  if (!recipients.length) return db;

  const emailNotif: NotificationRecord = {
    id: nextCode(db.notifications.map((n) => n.id), "NT"),
    at: nowIso(),
    trigger: "discrepancy",
    channel: "email",
    recipients: Array.from(new Set(recipients)),
    cc: db.settings.emailCc,
    subject: input.subject,
    body: input.body,
    href: input.href,
    status: "sent",
  };
  const nextNotifs: NotificationRecord[] = [emailNotif];
  if (db.settings.whatsappEnabled) {
    nextNotifs.push({
      id: nextCode([...db.notifications.map((n) => n.id), emailNotif.id], "NT"),
      at: nowIso(),
      trigger: "discrepancy",
      channel: "whatsapp",
      recipients: Array.from(new Set(recipients)),
      cc: [],
      subject: input.subject,
      body: input.body,
      href: input.href,
      status: "sent",
    });
  }
  return {
    ...db,
    notifications: [...nextNotifs, ...db.notifications].slice(0, 80),
  };
}

export function createOutOfStockEscalation(
  db: DbState,
  input: {
    salesOrderId: string;
    externalOrderNumber: string;
    customerName: string;
    productId: string;
    productName: string;
    sku: string;
    requestedQty: number;
    availableAtOrder: number;
    actorName?: string;
  },
): { db: DbState; escalation: EscalationCase } {
  const firstStep = db.workflowSteps[0];
  if (!firstStep) {
    throw new WorkflowError("No workflow steps are configured. Super Admin must define at least one step.");
  }
  const id = nextCode(db.escalations.map((e) => e.id), "ESC");
  const timestamp = nowIso();
  const firstDesName = designationName(db, firstStep.designationId);
  const actor = input.actorName || "store1920.com";

  const escalation: EscalationCase = {
    id,
    salesOrderId: input.salesOrderId,
    externalOrderNumber: input.externalOrderNumber,
    customerName: input.customerName,
    productId: input.productId,
    productName: input.productName,
    sku: input.sku,
    requestedQty: input.requestedQty,
    availableAtOrder: input.availableAtOrder,
    status: "open",
    currentStepIndex: 0,
    currentStepId: firstStep.id,
    currentDesignationId: firstStep.designationId,
    createdAt: timestamp,
    updatedAt: timestamp,
    history: [
      {
        id: uid("EH"),
        at: timestamp,
        actor,
        designationName: "System",
        action: "Out-of-stock alert triggered",
        note: `Order ${input.externalOrderNumber} (${input.salesOrderId}) requested ${input.requestedQty}× ${input.productName} (${input.sku}), only ${input.availableAtOrder} available. Alerted ${firstDesName}.`,
      },
    ],
  };

  let next: DbState = {
    ...db,
    escalations: [escalation, ...db.escalations],
    activity: [
      {
        id: uid("AC"),
        at: timestamp,
        actor,
        text: `Out-of-stock alert ${id} for ${input.externalOrderNumber} (${input.productName}) routed to ${firstDesName}.`,
        href: "/escalations",
      },
      ...db.activity,
    ].slice(0, 60),
  };

  const notifyList = firstStep.visibleDesignationIds?.length
    ? Array.from(new Set([firstStep.designationId, ...firstStep.visibleDesignationIds]))
    : [firstStep.designationId];
  for (const desId of notifyList) {
    next = notifyDesignation(next, {
      designationId: desId,
      subject: `Low / Out-of-stock alert ${id}: ${input.productName} (${input.externalOrderNumber})`,
      body: `Item ${input.productName} (${input.sku}) has ${input.availableAtOrder} available (requested ${input.requestedQty}). Action required by ${designationName(next, desId)}: review or send to Procurement.`,
      href: "/escalations",
    });
  }

  return { db: next, escalation };
}

export function actOnEscalation(
  db: DbState,
  user: User,
  input: {
    escalationId: string;
    decision: "forward" | "resolve" | "send_back";
    note?: string;
    proposedProduct?: string;
    proposedSupplier?: string;
    proposedCost?: string;
    approvedQuantity?: number;
    quotationRef?: string;
    quotationAmount?: string;
    paymentMethod?: string;
    paymentReference?: string;
    paymentReceiptName?: string;
    paymentReceiptDataUrl?: string;
  },
): DbState {
  const item = db.escalations.find((e) => e.id === input.escalationId);
  if (!item) throw new WorkflowError("Escalation case not found.", 404);
  if (item.status === "resolved") throw new WorkflowError(`Case ${item.id} is already resolved.`, 409);

  const currentStep = db.workflowSteps[item.currentStepIndex] ?? db.workflowSteps.find((s) => s.id === item.currentStepId);
  const allowedDesignations = currentStep?.visibleDesignationIds?.length
    ? new Set([item.currentDesignationId, ...currentStep.visibleDesignationIds])
    : new Set([item.currentDesignationId]);

  if (!isSuperAdmin(user) && !allowedDesignations.has(user.designationId)) {
    throw new WorkflowError(
      `Action restricted: this step belongs to ${designationName(db, item.currentDesignationId)}.`,
      403,
    );
  }

  const actorDesName = designationName(db, user.designationId);
  const timestamp = nowIso();
  const note = (input.note ?? "").trim();

  if (input.decision === "resolve") {
    const event: EscalationEvent = {
      id: uid("EH"),
      at: timestamp,
      actor: user.name,
      designationName: actorDesName,
      action: `Resolved at "${currentStep?.title ?? "Step"}"`,
      note: note || "Resolved and closed.",
    };
    const next: DbState = {
      ...db,
      escalations: db.escalations.map((e) =>
        e.id === item.id
          ? {
              ...e,
              status: "resolved",
              resolutionNote: note || "Resolved and closed.",
              updatedAt: timestamp,
              history: [...e.history, event],
            }
          : e,
      ),
      salesOrders: db.salesOrders.map((so) =>
        so.id === item.salesOrderId && so.status === "out_of_stock_hold"
          ? { ...so, status: "confirmed", updatedAt: timestamp }
          : so,
      ),
      activity: [
        {
          id: uid("AC"),
          at: timestamp,
          actor: user.name,
          text: `${actorDesName} resolved escalation ${item.id} (${item.productName}).`,
          href: "/escalations",
        },
        ...db.activity,
      ].slice(0, 60),
    };
    return next;
  }

  if (input.decision === "send_back") {
    if (item.currentStepIndex <= 0) {
      throw new WorkflowError("Cannot send back from the first step.");
    }
    if (!note) throw new WorkflowError("Please provide a reason when sending a case back.");
    const prevIndex = item.currentStepIndex - 1;
    const prevStep = db.workflowSteps[prevIndex];
    const prevDesName = designationName(db, prevStep.designationId);
    const event: EscalationEvent = {
      id: uid("EH"),
      at: timestamp,
      actor: user.name,
      designationName: actorDesName,
      action: `Sent back to ${prevDesName} (${prevStep.title})`,
      note,
    };
    let next: DbState = {
      ...db,
      escalations: db.escalations.map((e) =>
        e.id === item.id
          ? {
              ...e,
              currentStepIndex: prevIndex,
              currentStepId: prevStep.id,
              currentDesignationId: prevStep.designationId,
              updatedAt: timestamp,
              history: [...e.history, event],
            }
          : e,
      ),
      activity: [
        {
          id: uid("AC"),
          at: timestamp,
          actor: user.name,
          text: `${actorDesName} sent ${item.id} back to ${prevDesName}: ${note}`,
          href: "/escalations",
        },
        ...db.activity,
      ].slice(0, 60),
    };
    next = notifyDesignation(next, {
      designationId: prevStep.designationId,
      subject: `Returned to ${prevDesName}: ${item.id} (${item.productName})`,
      body: `${user.name} (${actorDesName}) returned ${item.id} to ${prevStep.title}. Reason: ${note}`,
      href: "/escalations",
    });
    return next;
  }

  // Forward to next step (or complete if at final step)
  const proposedProduct = input.proposedProduct?.trim() || item.proposedProduct;
  const proposedSupplier = input.proposedSupplier?.trim() || item.proposedSupplier;
  const proposedCost = input.proposedCost?.trim() || item.proposedCost;
  const approvedQuantity =
    typeof input.approvedQuantity === "number" && Number.isFinite(input.approvedQuantity) && input.approvedQuantity > 0
      ? Math.round(input.approvedQuantity)
      : item.approvedQuantity;
  const quotationRef = input.quotationRef?.trim() || item.quotationRef;
  const quotationAmount = input.quotationAmount?.trim() || item.quotationAmount;
  const paymentMethod = input.paymentMethod?.trim() || item.paymentMethod;
  const paymentReference = input.paymentReference?.trim() || item.paymentReference;
  const paymentReceiptName = input.paymentReceiptName?.trim() || item.paymentReceiptName;
  const paymentReceiptDataUrl = input.paymentReceiptDataUrl?.trim() || item.paymentReceiptDataUrl;

  if (currentStep?.requiresProductDetails && !proposedSupplier && !proposedProduct) {
    throw new WorkflowError("Enter supplier availability details before returning to Operation.");
  }
  if (currentStep?.requiresQuantity && (!approvedQuantity || approvedQuantity <= 0)) {
    throw new WorkflowError("Enter the required quantity before sending to the Marketing Manager.");
  }
  if (currentStep?.requiresQuotation && !quotationRef && !quotationAmount) {
    throw new WorkflowError("Enter the supplier quotation reference or quoted amount before sending to the Marketing Manager.");
  }
  if (currentStep?.requiresPaymentRef) {
    if (!paymentReference) {
      throw new WorkflowError("Enter the payment reference before submitting payment.");
    }
    if (!paymentReceiptName) {
      throw new WorkflowError("Upload the payment / transfer receipt before submitting payment.");
    }
  }

  const nextIndex = item.currentStepIndex + 1;
  const nextStep = db.workflowSteps[nextIndex];

  if (!nextStep) {
    // Completed the final step in the workflow!
    const event: EscalationEvent = {
      id: uid("EH"),
      at: timestamp,
      actor: user.name,
      designationName: actorDesName,
      action: `Completed final step: ${currentStep?.title ?? "Done"}`,
      note: note || "Workflow completed and procurement confirmed.",
    };
    return {
      ...db,
      escalations: db.escalations.map((e) =>
        e.id === item.id
          ? {
              ...e,
              status: "resolved",
              proposedProduct,
              proposedSupplier,
              proposedCost,
              approvedQuantity,
              quotationRef,
              quotationAmount,
              paymentMethod,
              paymentReference,
              paymentReceiptName,
              paymentReceiptDataUrl,
              resolutionNote: note || "Completed full approval, payment, and procurement workflow.",
              updatedAt: timestamp,
              history: [...e.history, event],
            }
          : e,
      ),
      salesOrders: db.salesOrders.map((so) =>
        so.id === item.salesOrderId && so.status === "out_of_stock_hold"
          ? { ...so, status: "confirmed", updatedAt: timestamp }
          : so,
      ),
      activity: [
        {
          id: uid("AC"),
          at: timestamp,
          actor: user.name,
          text: `${actorDesName} completed final workflow step for ${item.id} (${item.externalOrderNumber}).`,
          href: "/escalations",
        },
        ...db.activity,
      ].slice(0, 60),
    };
  }

  const nextDesName = designationName(db, nextStep.designationId);
  const detailBits = [
    note,
    currentStep?.requiresProductDetails && (proposedProduct || proposedSupplier)
      ? `Availability: ${proposedProduct || item.productName}${proposedSupplier ? ` · Supplier: ${proposedSupplier}` : ""}${proposedCost ? ` · Est. Cost: ${proposedCost}` : ""}`
      : "",
    currentStep?.requiresQuantity && approvedQuantity ? `Approved Qty: ${approvedQuantity}` : "",
    currentStep?.requiresQuotation && (quotationRef || quotationAmount)
      ? `Quotation: ${quotationRef || "Attached"}${quotationAmount ? ` · Amount: ${quotationAmount}` : ""}`
      : "",
    currentStep?.requiresPaymentRef && paymentReference
      ? `Payment (${paymentMethod || "Bank Transfer"}): ${paymentReference}${paymentReceiptName ? ` · Receipt: ${paymentReceiptName}` : ""}`
      : "",
  ].filter(Boolean);

  const event: EscalationEvent = {
    id: uid("EH"),
    at: timestamp,
    actor: user.name,
    designationName: actorDesName,
    action: `${currentStep?.actionLabel ?? "Forwarded"} → ${nextDesName}`,
    note: detailBits.join(" | ") || undefined,
  };

  let next: DbState = {
    ...db,
    escalations: db.escalations.map((e) =>
      e.id === item.id
        ? {
            ...e,
            currentStepIndex: nextIndex,
            currentStepId: nextStep.id,
            currentDesignationId: nextStep.designationId,
            proposedProduct,
            proposedSupplier,
            proposedCost,
            approvedQuantity,
            quotationRef,
            quotationAmount,
            paymentMethod,
            paymentReference,
            paymentReceiptName,
            paymentReceiptDataUrl,
            updatedAt: timestamp,
            history: [...e.history, event],
          }
        : e,
    ),
    activity: [
      {
        id: uid("AC"),
        at: timestamp,
        actor: user.name,
        text: `${actorDesName} moved ${item.id} (${item.productName}) → ${nextStep.title} (${nextDesName}).`,
        href: "/escalations",
      },
      ...db.activity,
    ].slice(0, 60),
  };

  // If this step specifies confirmation recipients (e.g. Accounts payment accepted -> notify Procurement, Operation, Marketing Manager)
  if (currentStep?.notifyOnCompleteDesignationIds?.length) {
    const confirmTargets = Array.from(new Set(currentStep.notifyOnCompleteDesignationIds));
    for (const desId of confirmTargets) {
      next = notifyDesignation(next, {
        designationId: desId,
        subject: `Payment Confirmed & Transfer Receipt Ready: ${item.id} — ${item.productName}`,
        body: `Accounts (${user.name}) completed payment via ${paymentMethod || "Bank Transfer"} (Ref: ${paymentReference || "—"}) and uploaded receipt "${paymentReceiptName || "receipt"}". You can now download the transfer receipt on /escalations and proceed with procurement.`,
        href: "/escalations",
      });
    }
  } else {
    next = notifyDesignation(next, {
      designationId: nextStep.designationId,
      subject: `Action required (${nextStep.title}): ${item.id} — ${item.productName}`,
      body: `${user.name} (${actorDesName}) forwarded ${item.id} (${item.externalOrderNumber}) to ${nextDesName}.${detailBits.length ? ` Details: ${detailBits.join(" | ")}` : ""}`,
      href: "/escalations",
    });
  }

  return next;
}

export function saveDesignation(
  db: DbState,
  user: User,
  input: { id?: string; name: string; description?: string },
): DbState {
  if (!isSuperAdmin(user)) {
    throw new WorkflowError("Only Super Admin can manage designations.", 403);
  }
  const name = input.name.trim();
  if (!name) throw new WorkflowError("Designation name is required.");
  const code = name.toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "") || "CUSTOM";

  if (input.id) {
    return {
      ...db,
      designations: db.designations.map((d) =>
        d.id === input.id ? { ...d, name, code, description: (input.description ?? d.description).trim() } : d,
      ),
    };
  }
  const duplicate = db.designations.some((d) => d.name.toLowerCase() === name.toLowerCase());
  if (duplicate) throw new WorkflowError(`Designation "${name}" already exists.`, 409);

  const created: Designation = {
    id: nextCode(db.designations.map((d) => d.id), "DES"),
    name,
    code,
    description: (input.description ?? "").trim() || "Custom department designation.",
  };

  return {
    ...db,
    designations: [...db.designations, created],
    activity: [
      {
        id: uid("AC"),
        at: nowIso(),
        actor: user.name,
        text: `Super Admin added new designation: ${name}.`,
        href: "/admin",
      },
      ...db.activity,
    ].slice(0, 60),
  };
}

export function deleteDesignation(db: DbState, user: User, designationId: string): DbState {
  if (!isSuperAdmin(user)) {
    throw new WorkflowError("Only Super Admin can remove designations.", 403);
  }
  const target = db.designations.find((d) => d.id === designationId);
  if (!target) throw new WorkflowError("Designation not found.", 404);
  if (target.system) throw new WorkflowError("Built-in system designations cannot be deleted.");
  if (db.users.some((u) => u.designationId === designationId)) {
    throw new WorkflowError("Reassign staff from this designation before removing it.", 409);
  }
  if (db.workflowSteps.some((s) => s.designationId === designationId)) {
    throw new WorkflowError("Remove this designation from workflow steps before deleting it.", 409);
  }
  return {
    ...db,
    designations: db.designations.filter((d) => d.id !== designationId),
  };
}

export function updateWorkflowSteps(db: DbState, user: User, steps: WorkflowStep[]): DbState {
  if (!isSuperAdmin(user)) {
    throw new WorkflowError("Only Super Admin can edit the workflow flow.", 403);
  }
  if (!Array.isArray(steps) || steps.length === 0) {
    throw new WorkflowError("Workflow must contain at least one step.");
  }
  const validDesIds = new Set(db.designations.map((d) => d.id));
  const sanitized: WorkflowStep[] = steps.map((step, index) => {
    const title = (step.title ?? "").trim();
    if (!title) throw new WorkflowError(`Step ${index + 1} needs a title.`);
    if (!validDesIds.has(step.designationId)) {
      throw new WorkflowError(`Step ${index + 1} references an unknown designation.`);
    }
    return {
      id: step.id?.trim() || `WF-${index + 1}`,
      title,
      designationId: step.designationId,
      ...(step.visibleDesignationIds?.length ? { visibleDesignationIds: step.visibleDesignationIds } : {}),
      actionLabel: (step.actionLabel ?? "").trim() || "Approve & Forward",
      canResolve: Boolean(step.canResolve),
      requiresProductDetails: Boolean(step.requiresProductDetails),
      requiresQuantity: Boolean(step.requiresQuantity),
      requiresQuotation: Boolean(step.requiresQuotation),
      requiresPaymentRef: Boolean(step.requiresPaymentRef),
      ...(step.notifyOnCompleteDesignationIds?.length ? { notifyOnCompleteDesignationIds: step.notifyOnCompleteDesignationIds } : {}),
      description: (step.description ?? "").trim(),
    };
  });

  return {
    ...db,
    workflowSteps: sanitized,
    activity: [
      {
        id: uid("AC"),
        at: nowIso(),
        actor: user.name,
        text: `Super Admin updated the Out-of-Stock & Approval workflow (${sanitized.length} steps).`,
        href: "/admin",
      },
      ...db.activity,
    ].slice(0, 60),
  };
}
