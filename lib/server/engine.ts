import {
  activeRequestFor,
  allows,
  canDecide,
  canVerifyReceipt,
  deriveOrderStatus,
  hasReceiptActivity,
  latestQuotationFor,
  lineOutstanding,
  nextCode,
  suggestedQty,
} from "@/lib/model";
import type {
  Comment,
  HistoryEvent,
  Movement,
  NotificationRecord,
  NotificationTrigger,
  OrderLine,
  PaymentStatus,
  Product,
  PurchaseOrder,
  PurchaseRequest,
  Quotation,
  Receipt,
  ReceiptLine,
  Role,
  SalesChannel,
  SalesOrder,
  SalesOrderLine,
  SalesOrderStatus,
  State,
  Supplier,
  User,
} from "@/lib/types";

type DbState = Omit<State, "session">;

export class WorkflowError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

function uid(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}

function nowIso() {
  return new Date().toISOString();
}

function mapById<T extends { id: string }>(items: T[], id: string, patch: (item: T) => T) {
  return items.map((item) => (item.id === id ? patch(item) : item));
}

function nextRequestId(db: DbState) {
  const max = db.requests.reduce((highest, request) => {
    const value = Number(request.id.slice(3));
    return Number.isFinite(value) ? Math.max(highest, value) : highest;
  }, 2400);
  return `PR-${max + 1}`;
}

function historyEvent(actor: string, action: string, detail?: string): HistoryEvent {
  return { id: uid("HS"), at: nowIso(), actor, action, detail };
}

function pushActivity(db: DbState, actor: string, text: string, href: string): DbState {
  return {
    ...db,
    activity: [{ id: uid("AC"), at: nowIso(), actor, text, href }, ...db.activity].slice(0, 60),
  };
}

function emailsForRoles(db: DbState, roles: Role[]): string[] {
  return db.users
    .filter((u) => u.active && roles.includes(u.role))
    .map((u) => u.email);
}

function emitNotifications(
  db: DbState,
  input: {
    trigger: NotificationTrigger;
    roles: Role[];
    extraRecipients?: string[];
    subject: string;
    body: string;
    href: string;
  },
): DbState {
  const recipients = Array.from(new Set([...emailsForRoles(db, input.roles), ...(input.extraRecipients ?? [])]));
  if (recipients.length === 0) return db;
  const created: NotificationRecord[] = [
    {
      id: nextCode(db.notifications.map((n) => n.id), "NT"),
      at: nowIso(),
      trigger: input.trigger,
      channel: "email",
      recipients,
      cc: db.settings.emailCc,
      subject: input.subject,
      body: input.body,
      href: input.href,
      status: "sent",
    },
  ];
  if (db.settings.whatsappEnabled) {
    created.push({
      id: nextCode([...db.notifications.map((n) => n.id), created[0].id], "NT"),
      at: nowIso(),
      trigger: input.trigger,
      channel: "whatsapp",
      recipients,
      cc: [],
      subject: input.subject,
      body: input.body,
      href: input.href,
      status: "sent",
    });
  }
  return {
    ...db,
    notifications: [...created, ...db.notifications].slice(0, 80),
  };
}

/**
 * Low-stock evaluator (Business Guide pages 1 & 7):
 * - Only monitored products trigger automatically.
 * - At exactly threshold (20), NO request is created.
 * - At threshold - 1 (19) or fewer, creates a PR for the predefined reorderQuantity.
 * - Blocks duplicate open requests for the same (productId, location).
 */
export function evaluateLowStock(db: DbState, product: Product): DbState {
  if (!product.monitored) return db;
  if (product.available >= product.threshold) return db;
  const fullState: State = { ...db, session: null };
  if (activeRequestFor(fullState, product.id, product.location)) return db;

  const quote = latestQuotationFor(fullState, product.id, product.supplierId);
  const qty = suggestedQty(product);
  const request: PurchaseRequest = {
    id: nextRequestId(db),
    productId: product.id,
    location: product.location,
    quantity: qty,
    status: "pending_procurement",
    source: "automatic",
    createdAt: nowIso(),
    createdBy: "System",
    quotationId: quote?.id,
    comments: [],
    history: [
      historyEvent(
        "System",
        "Request created",
        `Monitored product at ${product.location} fell below ${product.threshold} available units (${product.available} left). Predefined reorder: ${qty} ${product.unit}.`,
      ),
    ],
  };

  let next: DbState = {
    ...db,
    requests: [request, ...db.requests],
  };
  next = pushActivity(
    next,
    "System",
    `Low-stock evaluator created ${request.id} for ${product.name} (${product.available} < ${product.threshold}).`,
    `/purchase-requests/${request.id}`,
  );
  next = emitNotifications(next, {
    trigger: "new_request",
    roles: ["manager"],
    subject: `New low-stock request ${request.id}: ${product.name}`,
    body: `${product.name} (${product.sku}) at ${product.location} fell to ${product.available} ${product.unit} (threshold ${product.threshold}). Review reorder of ${qty} ${product.unit}.`,
    href: `/purchase-requests/${request.id}`,
  });
  return next;
}

export function adjustStock(
  db: DbState,
  user: User,
  input: { productId: string; delta: number; note: string },
): DbState {
  if (!allows(user.role, "adjustStock")) {
    throw new WorkflowError("Only Stock / Receiving or Administrator can adjust stock.", 403);
  }
  const product = db.products.find((p) => p.id === input.productId);
  if (!product) throw new WorkflowError("Product not found.", 404);
  if (!Number.isInteger(input.delta) || input.delta === 0) {
    throw new WorkflowError("Stock change must be a non-zero whole number.");
  }
  const available = product.available + input.delta;
  if (available < 0) {
    throw new WorkflowError("Available stock cannot go below zero.");
  }
  const note = input.note.trim();
  if (!note) throw new WorkflowError("A reason/note is required for stock adjustments.");

  const movement: Movement = {
    id: uid("MV"),
    productId: product.id,
    at: nowIso(),
    kind: "adjustment",
    quantity: input.delta,
    note,
    actor: user.name,
  };
  let next: DbState = {
    ...db,
    products: mapById(db.products, product.id, (item) => ({ ...item, available })),
    movements: [movement, ...db.movements],
  };
  next = pushActivity(
    next,
    user.name,
    `Adjusted ${product.name} by ${input.delta > 0 ? "+" : ""}${input.delta} (now ${available}).`,
    `/inventory/${product.id}`,
  );
  const updated = next.products.find((item) => item.id === product.id);
  return updated ? evaluateLowStock(next, updated) : next;
}

export function updateProductConfig(
  db: DbState,
  user: User,
  input: { productId: string; monitored?: boolean; threshold?: number; reorderQuantity?: number },
): DbState {
  if (!allows(user.role, "setThreshold")) {
    throw new WorkflowError("Only Manager or Administrator can change monitoring or reorder settings.", 403);
  }
  const product = db.products.find((p) => p.id === input.productId);
  if (!product) throw new WorkflowError("Product not found.", 404);

  const threshold = input.threshold !== undefined ? input.threshold : product.threshold;
  const reorderQuantity = input.reorderQuantity !== undefined ? input.reorderQuantity : product.reorderQuantity;
  const monitored = input.monitored !== undefined ? input.monitored : product.monitored;

  if (!Number.isInteger(threshold) || threshold < 1) {
    throw new WorkflowError("Threshold must be a whole number of at least 1.");
  }
  if (!Number.isInteger(reorderQuantity) || reorderQuantity < 1) {
    throw new WorkflowError("Reorder quantity must be a whole number of at least 1.");
  }

  let next: DbState = {
    ...db,
    products: mapById(db.products, product.id, (item) => ({
      ...item,
      monitored,
      threshold,
      reorderQuantity,
    })),
  };
  next = pushActivity(
    next,
    user.name,
    `Updated ${product.name}: monitored=${monitored ? "on" : "off"}, threshold=${threshold}, reorder=${reorderQuantity}.`,
    `/inventory/${product.id}`,
  );
  const updated = next.products.find((item) => item.id === product.id);
  return updated ? evaluateLowStock(next, updated) : next;
}

export function createManualRequest(
  db: DbState,
  user: User,
  input: { productId: string; quantity: number; comment?: string },
): { db: DbState; request: PurchaseRequest } {
  if (!allows(user.role, "createRequest")) {
    throw new WorkflowError("You are not authorized to create purchase requests.", 403);
  }
  const product = db.products.find((p) => p.id === input.productId);
  if (!product) throw new WorkflowError("Product not found.", 404);
  const fullState: State = { ...db, session: null };
  const duplicate = activeRequestFor(fullState, product.id, product.location);
  if (duplicate) {
    throw new WorkflowError(
      `Duplicate blocked: ${duplicate.id} is already open for ${product.name} at ${product.location}.`,
      409,
    );
  }
  if (!Number.isInteger(input.quantity) || input.quantity < 1) {
    throw new WorkflowError("Quantity must be a whole number of at least 1.");
  }
  const commentText = (input.comment ?? "").trim();
  const comments: Comment[] = commentText
    ? [{ id: uid("CM"), at: nowIso(), author: user.name, text: commentText }]
    : [];
  const quote = latestQuotationFor(fullState, product.id, product.supplierId);
  const request: PurchaseRequest = {
    id: nextRequestId(db),
    productId: product.id,
    location: product.location,
    quantity: input.quantity,
    status: "pending_procurement",
    source: "manual",
    createdAt: nowIso(),
    createdBy: user.name,
    quotationId: quote?.id,
    comments,
    history: [historyEvent(user.name, "Manual request created", `Requested ${input.quantity} ${product.unit}. Routed to Procurement to check supplier availability.`)],
  };

  let next: DbState = { ...db, requests: [request, ...db.requests] };
  next = pushActivity(next, user.name, `Created ${request.id} for ${product.name} (${input.quantity} ${product.unit}) → Procurement.`, `/purchase-requests/${request.id}`);
  next = emitNotifications(next, {
    trigger: "new_request",
    roles: ["procurement"],
    subject: `Supplier availability check required: ${request.id} (${product.name})`,
    body: `${user.name} created purchase request ${request.id} for ${input.quantity} ${product.unit} of ${product.name}. Check with suppliers if available and respond to Operation.`,
    href: `/purchase-requests/${request.id}`,
  });
  return { db: next, request };
}

export function addRequestComment(db: DbState, user: User, input: { requestId: string; text: string }): DbState {
  const text = input.text.trim();
  if (!text) throw new WorkflowError("Comment cannot be empty.");
  const request = db.requests.find((r) => r.id === input.requestId);
  if (!request) throw new WorkflowError("Purchase request not found.", 404);
  const comment: Comment = { id: uid("CM"), at: nowIso(), author: user.name, text };
  return {
    ...db,
    requests: mapById(db.requests, request.id, (item) => ({
      ...item,
      comments: [...item.comments, comment],
      history: [...item.history, historyEvent(user.name, "Comment added")],
    })),
  };
}

export function approveRequest(
  db: DbState,
  user: User,
  input: { requestId: string; approvedQuantity?: number; quotationId?: string; supplierId?: string; note?: string },
): DbState {
  const request = db.requests.find((r) => r.id === input.requestId);
  if (!request) throw new WorkflowError("Purchase request not found.", 404);
  if (request.status === "approved" || request.status === "rejected") {
    throw new WorkflowError(`Request ${request.id} is already ${request.status}.`, 409);
  }
  if (!canDecide(user.role, request.status)) {
    if (request.status === "pending_manager" && user.role === "accounts") {
      throw new WorkflowError("Accounts cannot approve before Manager approval.", 403);
    }
    throw new WorkflowError("You are not authorized to approve at this stage.", 403);
  }

  const product = db.products.find((p) => p.id === request.productId);
  const isProcurementStage = request.status === "pending_procurement";
  const chosenSupplier = input.supplierId ? db.suppliers.find((s) => s.id === input.supplierId) : undefined;
  if (isProcurementStage) {
    if (!db.suppliers.length) {
      throw new WorkflowError("No vendors yet. Add the supplier under Vendors & Quotes first, then choose it here.");
    }
    if (!chosenSupplier) {
      throw new WorkflowError("Choose the supplier from the list before sending to Operation.");
    }
  }
  const isManagerStage = request.status === "pending_manager";
  const nextStatus = isProcurementStage
    ? "pending_manager"
    : isManagerStage
      ? "pending_accounts"
      : "approved";

  let quantity = request.approvedQuantity ?? request.quantity;
  if (isManagerStage && input.approvedQuantity !== undefined) {
    if (!Number.isInteger(input.approvedQuantity) || input.approvedQuantity < 1) {
      throw new WorkflowError("Approved quantity must be a whole number of at least 1.");
    }
    quantity = input.approvedQuantity;
  }

  const quotationId = input.quotationId || request.quotationId;
  const note = (input.note ?? "").trim();
  if (isProcurementStage && !note) {
    throw new WorkflowError("Enter the availability details (lead time, price, stock confirmation) before sending to Operation.");
  }

  const actionLabel = isProcurementStage
    ? "Supplier availability confirmed by Procurement"
    : isManagerStage
      ? "Approved by Operation / Manager"
      : "Approved by Accounts";
  const detailParts = [
    isProcurementStage
      ? `Supplier: ${chosenSupplier?.name}. Available — sent to Operation: ${note}`
      : isManagerStage
        ? `Confirmed ${quantity} ${product?.unit ?? "units"}. Routed to Accounts.`
        : `Commercial terms & budget verified. Ready for Procurement.`,
  ];
  if (!isProcurementStage && note) detailParts.push(note);

  let next: DbState = {
    ...db,
    requests: mapById(db.requests, request.id, (item) => ({
      ...item,
      quantity,
      approvedQuantity: quantity,
      quotationId,
      ...(isProcurementStage ? { supplierId: chosenSupplier?.id, supplierResponse: note } : {}),
      status: nextStatus,
      comments: note
        ? [...item.comments, { id: uid("CM"), at: nowIso(), author: user.name, text: note }]
        : item.comments,
      history: [...item.history, historyEvent(user.name, actionLabel, detailParts.join(" "))],
    })),
  };

  next = pushActivity(
    next,
    user.name,
    `${actionLabel}: ${request.id}${product ? ` (${product.name}, ${quantity} ${product.unit})` : ""}.`,
    `/purchase-requests/${request.id}`,
  );
  next = emitNotifications(next, {
    trigger: isProcurementStage ? "new_request" : isManagerStage ? "manager_approved" : "accounts_approved",
    roles: isProcurementStage ? ["manager"] : isManagerStage ? ["accounts"] : ["procurement"],
    subject: isProcurementStage
      ? `Supplier available — Operation review required: ${request.id}`
      : isManagerStage
        ? `Accounts review required: ${request.id}`
        : `Approved for ordering: ${request.id}`,
    body: isProcurementStage
      ? `Procurement (${user.name}) confirmed ${product?.name ?? request.productId} is available. Supplier response: ${note}`
      : isManagerStage
        ? `${user.name} approved ${quantity} ${product?.unit ?? "units"} of ${product?.name ?? request.productId}. Review quotation, price, payment terms and budget.`
        : `${user.name} approved commercial terms for ${request.id} (${product?.name ?? request.productId}). Confirm supplier and issue the purchase order.`,
    href: `/purchase-requests/${request.id}`,
  });
  return next;
}

export function rejectRequest(
  db: DbState,
  user: User,
  input: { requestId: string; reason: string },
): DbState {
  const request = db.requests.find((r) => r.id === input.requestId);
  if (!request) throw new WorkflowError("Purchase request not found.", 404);
  if (!canDecide(user.role, request.status)) {
    throw new WorkflowError("You are not authorized to reject at this stage.", 403);
  }
  const reason = input.reason.trim();
  if (!reason) throw new WorkflowError("A rejection reason is required.");

  const who =
    request.status === "pending_procurement"
      ? "Procurement (Not Available)"
      : request.status === "pending_manager"
        ? "Operation / Manager"
        : "Accounts";
  const product = db.products.find((p) => p.id === request.productId);
  let next: DbState = {
    ...db,
    requests: mapById(db.requests, request.id, (item) => ({
      ...item,
      status: "rejected",
      rejectionReason: reason,
      history: [...item.history, historyEvent(user.name, `Rejected by ${who}`, reason)],
    })),
  };
  next = pushActivity(
    next,
    user.name,
    `Rejected ${request.id}${product ? ` (${product.name})` : ""}: ${reason}`,
    `/purchase-requests/${request.id}`,
  );
  next = emitNotifications(next, {
    trigger: "rejected",
    roles: ["warehouse", "procurement"],
    subject: `Purchase request ${request.id} rejected by ${who}`,
    body: `${user.name} rejected ${request.id} for ${product?.name ?? request.productId}. Reason: ${reason}`,
    href: `/purchase-requests/${request.id}`,
  });
  return next;
}

export function saveSupplier(
  db: DbState,
  user: User,
  input: Omit<Supplier, "id" | "createdAt"> & { id?: string },
): DbState {
  if (!allows(user.role, "supplier")) {
    throw new WorkflowError("Only Procurement or Administrator can manage suppliers.", 403);
  }
  const name = input.name.trim();
  const email = input.email.trim();
  if (!name || !email) throw new WorkflowError("Supplier name and email are required.");
  const leadDays = Math.max(1, Math.round(Number(input.leadDays)) || 1);
  const defaultPaymentTerms = (input.defaultPaymentTerms || "Net 30").trim();
  const currency = (input.currency || "AED").trim().toUpperCase();

  if (input.id) {
    const id = input.id;
    const next: DbState = {
      ...db,
      suppliers: mapById(db.suppliers, id, (item) => ({
        ...item,
        name,
        contact: input.contact.trim(),
        email,
        phone: input.phone.trim(),
        address: input.address.trim(),
        leadDays,
        defaultPaymentTerms,
        currency,
      })),
    };
    return pushActivity(next, user.name, `Updated supplier ${name}.`, "/suppliers");
  }

  const supplier: Supplier = {
    id: nextCode(db.suppliers.map((s) => s.id), "SUP"),
    name,
    contact: input.contact.trim(),
    email,
    phone: input.phone.trim(),
    address: input.address.trim(),
    leadDays,
    defaultPaymentTerms,
    currency,
    createdAt: nowIso(),
  };
  return pushActivity({ ...db, suppliers: [...db.suppliers, supplier] }, user.name, `Added supplier ${name}.`, "/suppliers");
}

export function saveQuotation(
  db: DbState,
  user: User,
  input: Omit<Quotation, "id" | "createdAt">,
): DbState {
  if (!allows(user.role, "supplier")) {
    throw new WorkflowError("Only Procurement or Administrator can record supplier quotations.", 403);
  }
  const reference = input.reference.trim();
  if (!reference) throw new WorkflowError("Quotation reference is required.");
  if (!db.suppliers.some((s) => s.id === input.supplierId)) throw new WorkflowError("Supplier not found.", 404);
  if (!db.products.some((p) => p.id === input.productId)) throw new WorkflowError("Product not found.", 404);
  if (!Number.isFinite(input.unitPrice) || input.unitPrice <= 0) throw new WorkflowError("Unit price must be greater than zero.");

  const quotation: Quotation = {
    id: nextCode(db.quotations.map((q) => q.id), "QT"),
    reference,
    supplierId: input.supplierId,
    productId: input.productId,
    unitPrice: input.unitPrice,
    currency: (input.currency || "AED").trim().toUpperCase(),
    paymentTerms: (input.paymentTerms || "Net 30").trim(),
    validUntil: input.validUntil || "2026-12-31",
    createdAt: nowIso(),
  };
  const next: DbState = {
    ...db,
    quotations: [quotation, ...db.quotations],
    // Attach to any open request for this product that doesn't have a quotation yet
    requests: db.requests.map((r) =>
      r.productId === quotation.productId && !r.quotationId && r.status !== "rejected"
        ? { ...r, quotationId: quotation.id }
        : r,
    ),
  };
  return pushActivity(next, user.name, `Added quotation ${quotation.reference} (${quotation.currency} ${quotation.unitPrice}).`, "/suppliers");
}

export function createOrder(
  db: DbState,
  user: User,
  input: {
    supplierId: string;
    expectedDelivery: string;
    quotationRef?: string;
    currency?: string;
    paymentTerms?: string;
    notes: string;
    lines: { productId: string; requestId: string; quantity: number; unitPrice: number }[];
  },
): { db: DbState; order: PurchaseOrder } {
  if (!allows(user.role, "order")) {
    throw new WorkflowError("Only Procurement or Administrator can issue purchase orders.", 403);
  }
  if (!input.lines.length) throw new WorkflowError("Select at least one approved request.");
  if (!input.expectedDelivery) throw new WorkflowError("Expected delivery date is required.");
  const supplier = db.suppliers.find((s) => s.id === input.supplierId);
  if (!supplier) throw new WorkflowError("Supplier not found.", 404);

  const lines: OrderLine[] = [];
  for (const line of input.lines) {
    const request = db.requests.find((r) => r.id === line.requestId);
    const product = db.products.find((p) => p.id === line.productId);
    if (!request || !product || request.productId !== product.id) {
      throw new WorkflowError("Invalid request/product line.");
    }
    if (request.status !== "approved") {
      throw new WorkflowError(`Request ${request.id} requires both Manager and Accounts approvals before ordering.`, 409);
    }
    if (request.orderId) {
      throw new WorkflowError(`Request ${request.id} is already linked to ${request.orderId}.`, 409);
    }
    if (product.supplierId !== supplier.id) {
      throw new WorkflowError(`${product.name} is not supplied by ${supplier.name}.`);
    }
    if (!Number.isInteger(line.quantity) || line.quantity < 1) {
      throw new WorkflowError("Line quantity must be a whole number of at least 1.");
    }
    if (!Number.isFinite(line.unitPrice) || line.unitPrice <= 0) {
      throw new WorkflowError("Line unit price must be greater than zero.");
    }
    lines.push({
      productId: product.id,
      requestId: request.id,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      received: 0,
      accepted: 0,
      damaged: 0,
    });
  }

  const order: PurchaseOrder = {
    id: nextCode(db.orders.map((o) => o.id), "PO"),
    supplierId: supplier.id,
    quotationRef: input.quotationRef?.trim() || undefined,
    currency: (input.currency || supplier.currency || "AED").trim().toUpperCase(),
    paymentTerms: (input.paymentTerms || supplier.defaultPaymentTerms || "Net 30").trim(),
    status: "open",
    expectedDelivery: input.expectedDelivery,
    createdAt: nowIso(),
    createdBy: user.name,
    notes: (input.notes || "").trim(),
    lines,
  };

  const linked = new Map(lines.map((l) => [l.requestId, order.id]));
  let next: DbState = {
    ...db,
    orders: [order, ...db.orders],
    // IMPORTANT: Purchase order NEVER increases available stock — only tracks incoming commitment!
    products: db.products.map((product) => {
      const line = lines.find((item) => item.productId === product.id);
      return line ? { ...product, incoming: product.incoming + line.quantity } : product;
    }),
    requests: db.requests.map((request) => {
      const orderId = linked.get(request.id);
      if (!orderId) return request;
      return {
        ...request,
        orderId,
        history: [...request.history, historyEvent(user.name, `Purchase order ${order.id} issued`)],
      };
    }),
  };

  next = pushActivity(next, user.name, `Issued ${order.id} to ${supplier.name} (expected ${order.expectedDelivery}).`, `/purchase-orders/${order.id}`);
  next = emitNotifications(next, {
    trigger: "po_issued",
    roles: ["warehouse", "verifier", "accounts"],
    extraRecipients: db.settings.supplierNotifications ? [supplier.email] : [],
    subject: `Purchase order ${order.id} issued to ${supplier.name}`,
    body: `${user.name} issued ${order.id} (expected delivery ${order.expectedDelivery}, terms ${order.paymentTerms}). Receiving team can now track delivery.`,
    href: `/purchase-orders/${order.id}`,
  });
  return { db: next, order };
}

export function cancelOrder(db: DbState, user: User, orderId: string): DbState {
  if (!allows(user.role, "order")) {
    throw new WorkflowError("Only Procurement or Administrator can cancel a purchase order.", 403);
  }
  const order = db.orders.find((o) => o.id === orderId);
  if (!order) throw new WorkflowError("Purchase order not found.", 404);
  if (order.status !== "open") {
    throw new WorkflowError("Only open purchase orders can be cancelled.", 409);
  }
  const fullState: State = { ...db, session: null };
  if (hasReceiptActivity(fullState, order.id)) {
    throw new WorkflowError(
      "Cancellation blocked: receipt activity has already begun for this order. Procurement and Accounts must review any correction.",
      409,
    );
  }

  const next: DbState = {
    ...db,
    orders: mapById(db.orders, order.id, (item) => ({ ...item, status: "cancelled" })),
    products: db.products.map((product) => {
      const line = order.lines.find((item) => item.productId === product.id);
      if (!line) return product;
      return { ...product, incoming: Math.max(0, product.incoming - line.quantity) };
    }),
    requests: db.requests.map((request) => {
      if (request.orderId !== order.id) return request;
      return {
        ...request,
        orderId: undefined,
        history: [
          ...request.history,
          historyEvent(user.name, `Order ${order.id} cancelled`, "Cancelled before receipt activity; request can be re-ordered."),
        ],
      };
    }),
  };
  return pushActivity(next, user.name, `Cancelled ${order.id} before receipt activity.`, `/purchase-orders/${order.id}`);
}

export function recordDelivery(
  db: DbState,
  user: User,
  input: {
    orderId: string;
    deliveryNoteRef: string;
    documentName?: string;
    receivedDate?: string;
    discrepancyReason?: string;
    note?: string;
    lines: ReceiptLine[];
  },
): { db: DbState; receipt: Receipt } {
  if (!allows(user.role, "receive")) {
    throw new WorkflowError("Only Stock / Receiving or Administrator can record deliveries.", 403);
  }
  const order = db.orders.find((o) => o.id === input.orderId);
  if (!order) throw new WorkflowError("Purchase order not found.", 404);
  if (order.status === "cancelled" || order.status === "completed") {
    throw new WorkflowError(`Order ${order.id} is ${order.status} and cannot receive deliveries.`, 409);
  }
  const deliveryNoteRef = input.deliveryNoteRef.trim();
  if (!deliveryNoteRef) {
    throw new WorkflowError("Supplier delivery note reference is required.");
  }
  if (!input.lines.length) {
    throw new WorkflowError("Enter a delivered quantity on at least one line.");
  }

  let hasDiscrepancy = false;
  let overdeliveryFlag = false;

  for (const line of input.lines) {
    const orderLine = order.lines.find((l) => l.productId === line.productId);
    if (!orderLine) throw new WorkflowError(`Product ${line.productId} is not on ${order.id}.`);
    if (!Number.isInteger(line.delivered) || !Number.isInteger(line.accepted) || !Number.isInteger(line.damaged)) {
      throw new WorkflowError("Delivered, accepted, and damaged quantities must be whole numbers.");
    }
    if (line.delivered < 1 || line.accepted < 0 || line.damaged < 0) {
      throw new WorkflowError("Invalid receipt line quantities.");
    }
    if (line.accepted + line.damaged !== line.delivered) {
      throw new WorkflowError("Accepted plus rejected/damaged must equal physically delivered quantity.");
    }
    const outstanding = lineOutstanding(orderLine);
    if (line.damaged > 0 || line.delivered < outstanding) {
      hasDiscrepancy = true;
    }
    if (line.delivered > outstanding) {
      overdeliveryFlag = true;
      hasDiscrepancy = true;
    }
  }

  const discrepancyReason = (input.discrepancyReason ?? "").trim();
  if (hasDiscrepancy && !discrepancyReason) {
    throw new WorkflowError(
      overdeliveryFlag
        ? "Overdelivery detected — add a discrepancy reason for authorized review."
        : "Add a discrepancy reason explaining shortages or damaged/rejected units.",
    );
  }

  const receipt: Receipt = {
    id: nextCode(db.receipts.map((r) => r.id), "GR"),
    orderId: order.id,
    status: "awaiting_verification",
    recordedAt: nowIso(),
    recordedBy: user.name,
    recordedById: user.id,
    deliveryNoteRef,
    documentName: (input.documentName ?? "").trim() || `${deliveryNoteRef.toLowerCase()}.pdf`,
    receivedDate: input.receivedDate || nowIso().slice(0, 10),
    discrepancyReason: discrepancyReason || undefined,
    overdeliveryFlag: overdeliveryFlag || undefined,
    note: (input.note ?? "").trim(),
    lines: input.lines,
  };

  const deliveredMap = new Map(input.lines.map((l) => [l.productId, l.delivered]));
  const updatedOrder: PurchaseOrder = {
    ...order,
    lines: order.lines.map((l) => ({
      ...l,
      received: l.received + (deliveredMap.get(l.productId) ?? 0),
    })),
  };
  updatedOrder.status = deriveOrderStatus(updatedOrder);

  // IMPORTANT: Physical delivery does NOT increase available stock until verified!
  let next: DbState = {
    ...db,
    orders: mapById(db.orders, order.id, () => updatedOrder),
    receipts: [receipt, ...db.receipts],
  };
  next = pushActivity(
    next,
    user.name,
    `Recorded delivery ${receipt.id} (${deliveryNoteRef}) for ${order.id}. Stock unchanged until Authorized Verifier signs off.`,
    "/receiving?filter_by=Status.AwaitingVerification",
  );
  if (hasDiscrepancy) {
    next = emitNotifications(next, {
      trigger: "discrepancy",
      roles: ["procurement", "verifier", "accounts"],
      subject: `Delivery discrepancy on ${receipt.id} (${order.id})`,
      body: `${user.name} recorded ${receipt.id} (${deliveryNoteRef})${overdeliveryFlag ? " [OVERDELIVERY FLAGGED]" : ""}. Reason: ${discrepancyReason}`,
      href: "/receiving?filter_by=Status.AwaitingVerification",
    });
  }
  return { db: next, receipt };
}

/**
 * Verify goods receipt (Business Guide pages 2, 3, 6, 8):
 * - Authorized Verifier (or Admin) only.
 * - Separation of duties: the receiver CANNOT verify their own receipt.
 * - Idempotent / repeat protection: verifying an already-verified receipt returns 409 and never adds stock twice.
 * - Zero accepted units adds nothing (no stock movement).
 * - Adds ONLY verified accepted units to available stock.
 * - Order completes ONLY when accepted >= ordered on every line.
 */
export function verifyReceipt(db: DbState, user: User, receiptId: string): DbState {
  if (!allows(user.role, "verify")) {
    throw new WorkflowError("Only an Authorized Verifier or Administrator can verify receipts.", 403);
  }
  const receipt = db.receipts.find((r) => r.id === receiptId);
  if (!receipt) throw new WorkflowError("Goods receipt not found.", 404);
  if (receipt.status === "verified") {
    throw new WorkflowError(`Receipt ${receipt.id} was already verified by ${receipt.verifiedBy}. Stock will not be added twice.`, 409);
  }
  if (!canVerifyReceipt(user, receipt)) {
    throw new WorkflowError(
      `Separation of duties: ${receipt.recordedBy} recorded this delivery and cannot verify their own receipt. Sign in as an Authorized Verifier.`,
      403,
    );
  }
  const order = db.orders.find((o) => o.id === receipt.orderId);
  if (!order) throw new WorkflowError("Linked purchase order not found.", 404);

  const lineByProduct = new Map(receipt.lines.map((l) => [l.productId, l]));
  const updatedOrder: PurchaseOrder = {
    ...order,
    lines: order.lines.map((l) => {
      const rec = lineByProduct.get(l.productId);
      if (!rec) return l;
      return {
        ...l,
        accepted: l.accepted + rec.accepted,
        damaged: l.damaged + rec.damaged,
      };
    }),
  };
  updatedOrder.status = deriveOrderStatus(updatedOrder);

  const movements: Movement[] = receipt.lines
    .filter((l) => l.accepted > 0)
    .map((l) => ({
      id: uid("MV"),
      productId: l.productId,
      at: nowIso(),
      kind: "receipt" as const,
      quantity: l.accepted,
      note: `Verified ${receipt.id} (${receipt.deliveryNoteRef}, ${order.id}). Accepted ${l.accepted}, rejected/damaged ${l.damaged}.`,
      actor: user.name,
      receiptId: receipt.id,
    }));

  let next: DbState = {
    ...db,
    orders: mapById(db.orders, order.id, () => updatedOrder),
    receipts: mapById(db.receipts, receipt.id, (item) => ({
      ...item,
      status: "verified",
      verifiedAt: nowIso(),
      verifiedBy: user.name,
      verifiedById: user.id,
    })),
    products: db.products.map((product) => {
      const rec = lineByProduct.get(product.id);
      if (!rec) return product;
      return {
        ...product,
        // ONLY accepted units increase sellable stock!
        available: product.available + rec.accepted,
        // Incoming decreases ONLY by accepted units (damaged units are still outstanding!)
        incoming: Math.max(0, product.incoming - rec.accepted),
      };
    }),
    movements: [...movements, ...db.movements],
  };

  const summary = receipt.lines
    .filter((l) => l.accepted > 0)
    .map((l) => {
      const p = db.products.find((item) => item.id === l.productId);
      return `${p?.name ?? l.productId} +${l.accepted}`;
    })
    .join(", ");

  const remaining = updatedOrder.lines.reduce((sum, l) => sum + lineOutstanding(l), 0);
  next = pushActivity(
    next,
    user.name,
    `Verified ${receipt.id} (${order.id}). ${summary || "0 accepted units (no stock added)"}. ${remaining > 0 ? `${remaining} accepted units still outstanding.` : "Order completed."}`,
    `/purchase-orders/${order.id}`,
  );
  next = emitNotifications(next, {
    trigger: "receipt_verified",
    roles: ["warehouse", "procurement", "accounts"],
    subject: `Receipt ${receipt.id} verified — ${summary || "0 units posted"}`,
    body: `${user.name} verified ${receipt.id} for ${order.id}. ${summary || "Zero accepted units added nothing to stock."} Outstanding accepted units: ${remaining}.`,
    href: `/purchase-orders/${order.id}`,
  });
  return next;
}

export function retryNotification(db: DbState, user: User, notificationId: string): DbState {
  const target = db.notifications.find((n) => n.id === notificationId);
  if (!target) throw new WorkflowError("Notification not found.", 404);
  const next: DbState = {
    ...db,
    notifications: mapById(db.notifications, notificationId, (item) => ({
      ...item,
      status: "sent",
      error: undefined,
      at: nowIso(),
    })),
  };
  return pushActivity(next, user.name, `Retried notification ${notificationId} (${target.channel}).`, "/notifications");
}

export function saveUser(
  db: DbState,
  user: User,
  input: Omit<User, "id" | "active" | "designationId"> & { id?: string; designationId?: string },
): DbState {
  if (!allows(user.role, "admin")) {
    throw new WorkflowError("Administrator access required.", 403);
  }
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  if (!name || !email) throw new WorkflowError("Name and email are required.");
  const duplicate = db.users.some((u) => u.email.toLowerCase() === email && u.id !== input.id);
  if (duplicate) throw new WorkflowError("Another staff account already uses that email.", 409);

  const fallbackDes =
    input.designationId ||
    (input.role === "admin"
      ? "DES-ADMIN"
      : input.role === "accounts"
        ? "DES-ACC"
        : input.role === "procurement"
          ? "DES-PROC"
          : input.role === "verifier"
            ? "DES-VER"
            : input.role === "manager"
              ? "DES-OPS"
              : "DES-WH");

  if (input.id) {
    if (input.id === user.id && input.role !== user.role) {
      throw new WorkflowError("You cannot change your own administrator role.");
    }
    return {
      ...db,
      users: mapById(db.users, input.id, (item) => ({
        ...item,
        name,
        email,
        role: input.role,
        designationId: input.designationId ?? item.designationId,
      })),
    };
  }
  const created: User = {
    id: nextCode(db.users.map((u) => u.id), "USR"),
    name,
    email,
    role: input.role,
    designationId: fallbackDes,
    active: true,
  };
  return pushActivity({ ...db, users: [...db.users, created] }, user.name, `Added ${name} (${created.role}).`, "/admin");
}

export function setUserActive(db: DbState, user: User, userId: string, active: boolean): DbState {
  if (!allows(user.role, "admin")) throw new WorkflowError("Administrator access required.", 403);
  if (userId === user.id) throw new WorkflowError("You cannot deactivate your own account.");
  return {
    ...db,
    users: mapById(db.users, userId, (item) => ({ ...item, active })),
  };
}

export function updateSettings(
  db: DbState,
  user: User,
  input: {
    warehouseName: string;
    defaultThreshold: number;
    emailCc?: string[];
    whatsappEnabled?: boolean;
    supplierNotifications?: boolean;
    escalationHours?: number;
  },
): DbState {
  if (!allows(user.role, "admin")) throw new WorkflowError("Administrator access required.", 403);
  const warehouseName = input.warehouseName.trim();
  if (!warehouseName || !Number.isInteger(input.defaultThreshold) || input.defaultThreshold < 1) {
    throw new WorkflowError("Warehouse name and a whole-number threshold are required.");
  }
  const next: DbState = {
    ...db,
    settings: {
      warehouseName,
      defaultThreshold: input.defaultThreshold,
      emailCc: input.emailCc ?? db.settings.emailCc,
      whatsappEnabled: input.whatsappEnabled ?? db.settings.whatsappEnabled,
      supplierNotifications: input.supplierNotifications ?? db.settings.supplierNotifications,
      escalationHours: Math.max(1, Math.round(input.escalationHours ?? db.settings.escalationHours)),
    },
  };
  return pushActivity(next, user.name, "Updated warehouse and notification settings.", "/admin");
}

export function applyDefaultThreshold(db: DbState, user: User): DbState {
  if (!allows(user.role, "admin")) throw new WorkflowError("Administrator access required.", 403);
  const threshold = db.settings.defaultThreshold;
  let next: DbState = {
    ...db,
    products: db.products.map((product) => ({ ...product, threshold })),
  };
  next = pushActivity(next, user.name, `Applied threshold ${threshold} to all products and ran low-stock evaluator.`, "/admin");
  for (const product of next.products) {
    next = evaluateLowStock(next, product);
  }
  return next;
}

function nextSalesOrderId(db: DbState) {
  const max = db.salesOrders.reduce((highest, so) => {
    const value = Number(so.id.slice(3));
    return Number.isFinite(value) ? Math.max(highest, value) : highest;
  }, 1040);
  return `SO-${max + 1}`;
}

export function createSalesOrder(
  db: DbState,
  actorName: string,
  input: {
    externalOrderNumber?: string;
    channel?: SalesChannel;
    customerName: string;
    customerEmail?: string;
    customerPhone?: string;
    shippingAddress?: string;
    paymentStatus?: PaymentStatus;
    notes?: string;
    lines: { productId?: string; sku?: string; quantity: number; unitPrice?: number }[];
  },
): { db: DbState; salesOrder: SalesOrder; triggeredRequests: string[] } {
  const customerName = input.customerName.trim();
  if (!customerName) throw new WorkflowError("Customer name is required.");
  if (!input.lines.length) throw new WorkflowError("At least one product line is required.");

  const resolvedLines: SalesOrderLine[] = [];
  const requestedByProduct = new Map<string, number>();

  for (const raw of input.lines) {
    const product = db.products.find(
      (p) =>
        (raw.productId && p.id === raw.productId) ||
        (raw.sku && p.sku.toLowerCase() === raw.sku.trim().toLowerCase()),
    );
    if (!product) {
      throw new WorkflowError(`Product not found (${raw.sku || raw.productId || "unknown"}).`, 404);
    }
    const qty = Number(raw.quantity);
    if (!Number.isInteger(qty) || qty < 1) {
      throw new WorkflowError(`Invalid quantity for ${product.name}.`);
    }
    const cumulative = (requestedByProduct.get(product.id) ?? 0) + qty;
    if (cumulative > product.available) {
      throw new WorkflowError(
        `Insufficient stock for ${product.name}: requested ${cumulative}, only ${product.available} available.`,
        409,
      );
    }
    requestedByProduct.set(product.id, cumulative);

    const quote = latestQuotationFor({ ...db, session: null }, product.id, product.supplierId);
    const defaultRetail = quote ? Math.round(quote.unitPrice * 1.8) : 50;
    const unitPrice = raw.unitPrice && raw.unitPrice > 0 ? Number(raw.unitPrice) : defaultRetail;
    resolvedLines.push({ productId: product.id, quantity: qty, unitPrice });
  }

  const channel: SalesChannel = input.channel ?? "store1920.com";
  const id = nextSalesOrderId(db);
  const externalOrderNumber =
    (input.externalOrderNumber ?? "").trim() ||
    (channel === "store1920.com"
      ? `S1920-${Math.floor(88420 + Math.random() * 900)}`
      : channel === "mobile_app"
        ? `APP-${Math.floor(45000 + Math.random() * 900)}`
        : id);

  const timestamp = nowIso();
  const salesOrder: SalesOrder = {
    id,
    externalOrderNumber,
    channel,
    customerName,
    customerEmail: (input.customerEmail ?? "").trim(),
    customerPhone: (input.customerPhone ?? "").trim(),
    shippingAddress: (input.shippingAddress ?? "").trim(),
    paymentStatus: input.paymentStatus ?? "paid",
    status: "confirmed",
    createdAt: timestamp,
    updatedAt: timestamp,
    notes: (input.notes ?? "").trim(),
    lines: resolvedLines,
  };

  const movements: Movement[] = resolvedLines.map((line) => ({
    id: uid("MV"),
    productId: line.productId,
    at: timestamp,
    kind: "sale",
    quantity: -line.quantity,
    note: `${channel} order ${id} (${externalOrderNumber}) — ${customerName}`,
    actor: actorName,
    salesOrderId: id,
  }));

  let next: DbState = {
    ...db,
    salesOrders: [salesOrder, ...db.salesOrders],
    products: db.products.map((product) => {
      const deducted = requestedByProduct.get(product.id);
      if (!deducted) return product;
      return {
        ...product,
        available: product.available - deducted,
        reserved: product.reserved + deducted,
      };
    }),
    movements: [...movements, ...db.movements],
  };

  next = pushActivity(
    next,
    actorName,
    `New ${channel} order ${id} (${externalOrderNumber}) from ${customerName} (${resolvedLines.reduce((s, l) => s + l.quantity, 0)} units).`,
    `/sales-orders/${id}`,
  );

  const beforeRequestIds = new Set(next.requests.map((r) => r.id));
  for (const productId of requestedByProduct.keys()) {
    const updated = next.products.find((p) => p.id === productId);
    if (updated) {
      next = evaluateLowStock(next, updated);
    }
  }
  const triggeredRequests = next.requests
    .filter((r) => !beforeRequestIds.has(r.id))
    .map((r) => r.id);

  return { db: next, salesOrder, triggeredRequests };
}

export function updateSalesOrderStatus(
  db: DbState,
  user: User,
  input: {
    salesOrderId: string;
    status: SalesOrderStatus;
    carrier?: string;
    trackingNumber?: string;
  },
): DbState {
  if (!allows(user.role, "salesOrder")) {
    throw new WorkflowError("Only Stock / Receiving, Manager, or Administrator can update sales order fulfillment.", 403);
  }
  const order = db.salesOrders.find((o) => o.id === input.salesOrderId);
  if (!order) throw new WorkflowError("Sales order not found.", 404);
  if (order.status === "cancelled" || order.status === "delivered") {
    throw new WorkflowError(`Sales order ${order.id} is already ${order.status}.`, 409);
  }

  const nextStatus = input.status;
  if (nextStatus === "cancelled" && order.status === "shipped") {
    throw new WorkflowError("Cannot cancel a sales order after it has shipped.", 409);
  }

  const timestamp = nowIso();
  let products = db.products;
  let movements = db.movements;

  if (nextStatus === "delivered") {
    const qtyByProduct = new Map<string, number>();
    for (const line of order.lines) {
      qtyByProduct.set(line.productId, (qtyByProduct.get(line.productId) ?? 0) + line.quantity);
    }
    products = db.products.map((p) => {
      const qty = qtyByProduct.get(p.id);
      if (!qty) return p;
      return { ...p, reserved: Math.max(0, p.reserved - qty) };
    });
  } else if (nextStatus === "cancelled") {
    const qtyByProduct = new Map<string, number>();
    for (const line of order.lines) {
      qtyByProduct.set(line.productId, (qtyByProduct.get(line.productId) ?? 0) + line.quantity);
    }
    products = db.products.map((p) => {
      const qty = qtyByProduct.get(p.id);
      if (!qty) return p;
      return {
        ...p,
        available: p.available + qty,
        reserved: Math.max(0, p.reserved - qty),
      };
    });
    const reversals: Movement[] = order.lines.map((line) => ({
      id: uid("MV"),
      productId: line.productId,
      at: timestamp,
      kind: "adjustment",
      quantity: line.quantity,
      note: `Sales order ${order.id} (${order.externalOrderNumber}) cancelled — stock released.`,
      actor: user.name,
      salesOrderId: order.id,
    }));
    movements = [...reversals, ...db.movements];
  }

  const next: DbState = {
    ...db,
    products,
    movements,
    salesOrders: mapById(db.salesOrders, order.id, (item) => ({
      ...item,
      status: nextStatus,
      carrier: input.carrier?.trim() || item.carrier,
      trackingNumber: input.trackingNumber?.trim() || item.trackingNumber,
      updatedAt: timestamp,
    })),
  };

  return pushActivity(
    next,
    user.name,
    `Marked sales order ${order.id} (${order.externalOrderNumber}) as ${nextStatus}${input.trackingNumber ? ` · Tracking ${input.trackingNumber}` : ""}.`,
    `/sales-orders/${order.id}`,
  );
}
