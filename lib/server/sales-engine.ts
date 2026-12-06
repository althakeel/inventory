import { latestQuotationFor } from "@/lib/model";
import { evaluateLowStock, WorkflowError } from "@/lib/server/engine";
import { createOutOfStockEscalation } from "@/lib/server/workflow-engine";
import type {
  Movement,
  PaymentStatus,
  Product,
  SalesChannel,
  SalesOrder,
  SalesOrderLine,
  SalesOrderStatus,
  State,
  User,
} from "@/lib/types";

type DbState = Omit<State, "session">;

function uid(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}

function nowIso() {
  return new Date().toISOString();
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
): { db: DbState; salesOrder: SalesOrder; triggeredRequests: string[]; triggeredEscalations: string[] } {
  const customerName = input.customerName.trim();
  if (!customerName) throw new WorkflowError("Customer name is required.");
  if (!input.lines.length) throw new WorkflowError("At least one product line is required.");

  const resolvedLines: SalesOrderLine[] = [];
  const requestedByProduct = new Map<string, number>();
  const shortages: { product: Product; requestedQty: number }[] = [];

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
    requestedByProduct.set(product.id, cumulative);
    if (cumulative > product.available) {
      shortages.push({ product, requestedQty: cumulative });
    }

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

  const isOutOfStock = shortages.length > 0;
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
    status: isOutOfStock ? "out_of_stock_hold" : "confirmed",
    createdAt: timestamp,
    updatedAt: timestamp,
    notes: (input.notes ?? "").trim(),
    lines: resolvedLines,
  };

  // Deduct/reserve only for in-stock orders; out-of-stock orders go on hold & trigger Customer Support alert!
  const movements: Movement[] = isOutOfStock
    ? []
    : resolvedLines.map((line) => ({
        id: uid("MV"),
        productId: line.productId,
        at: timestamp,
        kind: "sale",
        quantity: -line.quantity,
        note: `${channel} order ${id} (${externalOrderNumber}) — ${customerName}`,
        actor: actorName,
        salesOrderId: id,
      }));

  const totalUnits = resolvedLines.reduce((sum, l) => sum + l.quantity, 0);
  let next: DbState = {
    ...db,
    salesOrders: [salesOrder, ...db.salesOrders],
    products: isOutOfStock
      ? db.products
      : db.products.map((product) => {
          const deducted = requestedByProduct.get(product.id);
          if (!deducted) return product;
          return {
            ...product,
            available: product.available - deducted,
            reserved: product.reserved + deducted,
          };
        }),
    movements: [...movements, ...db.movements],
    activity: [
      {
        id: uid("AC"),
        at: timestamp,
        actor: actorName,
        text: isOutOfStock
          ? `Out-of-stock ${channel} order ${id} (${externalOrderNumber}) from ${customerName} held & escalated to Customer Support.`
          : `New ${channel} order ${id} (${externalOrderNumber}) from ${customerName} (${totalUnits} units).`,
        href: isOutOfStock ? "/escalations" : `/sales-orders/${id}`,
      },
      ...db.activity,
    ].slice(0, 60),
  };

  const triggeredEscalations: string[] = [];
  if (isOutOfStock) {
    const seen = new Set<string>();
    for (const s of shortages) {
      if (seen.has(s.product.id)) continue;
      seen.add(s.product.id);
      const outcome = createOutOfStockEscalation(next, {
        salesOrderId: id,
        externalOrderNumber,
        customerName,
        productId: s.product.id,
        productName: s.product.name,
        sku: s.product.sku,
        requestedQty: s.requestedQty,
        availableAtOrder: s.product.available,
        actorName,
      });
      next = outcome.db;
      triggeredEscalations.push(outcome.escalation.id);
    }
  }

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

  return { db: next, salesOrder, triggeredRequests, triggeredEscalations };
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
  const allowedRoles = ["warehouse", "manager", "admin"];
  if (!allowedRoles.includes(user.role)) {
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

  return {
    ...db,
    products,
    movements,
    salesOrders: db.salesOrders.map((item) =>
      item.id === order.id
        ? {
            ...item,
            status: nextStatus,
            carrier: input.carrier?.trim() || item.carrier,
            trackingNumber: input.trackingNumber?.trim() || item.trackingNumber,
            updatedAt: timestamp,
          }
        : item,
    ),
    activity: [
      {
        id: uid("AC"),
        at: timestamp,
        actor: user.name,
        text: `Marked sales order ${order.id} (${order.externalOrderNumber}) as ${nextStatus}${input.trackingNumber ? ` · Tracking ${input.trackingNumber}` : ""}.`,
        href: `/sales-orders/${order.id}`,
      },
      ...db.activity,
    ].slice(0, 60),
  };
}
