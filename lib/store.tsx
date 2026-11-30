"use client";

import {
  createContext,
  useContext,
  useEffect,
  useReducer,
  useState,
} from "react";
import { createSeed } from "@/lib/seed";
import {
  activeRequestFor,
  allows,
  canDecide,
  currentUser,
  deriveOrderStatus,
  lineOutstanding,
  suggestedQty,
} from "@/lib/model";
import type {
  Comment,
  HistoryEvent,
  Movement,
  OrderLine,
  Product,
  PurchaseOrder,
  PurchaseRequest,
  Receipt,
  ReceiptLine,
  Role,
  State,
  Supplier,
  User,
} from "@/lib/types";

const STORAGE_KEY = "store1920.inventory.v1";

type Action =
  | { type: "hydrate"; state: State }
  | { type: "reset" }
  | { type: "login"; userId: string }
  | { type: "logout" }
  | { type: "adjustStock"; productId: string; delta: number; note: string }
  | { type: "setThreshold"; productId: string; threshold: number }
  | { type: "createRequest"; productId: string; quantity: number; comment: string }
  | { type: "comment"; requestId: string; text: string }
  | { type: "approve"; requestId: string }
  | { type: "reject"; requestId: string; reason: string }
  | { type: "saveSupplier"; supplier: Omit<Supplier, "id" | "createdAt"> & { id?: string } }
  | {
      type: "createOrder";
      id: string;
      supplierId: string;
      expectedDelivery: string;
      notes: string;
      lines: { productId: string; requestId: string; quantity: number; unitPrice: number }[];
    }
  | { type: "cancelOrder"; orderId: string }
  | {
      type: "recordDelivery";
      id: string;
      orderId: string;
      note: string;
      documentName: string;
      lines: ReceiptLine[];
    }
  | { type: "verifyReceipt"; receiptId: string }
  | { type: "saveUser"; user: Omit<User, "id" | "active"> & { id?: string } }
  | { type: "setUserActive"; userId: string; active: boolean }
  | { type: "updateSettings"; warehouseName: string; defaultThreshold: number }
  | { type: "applyThreshold" };

interface StoreValue {
  state: State | null;
  ready: boolean;
  dispatch: (action: Action) => void;
}

const StoreContext = createContext<StoreValue | null>(null);

function uid(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}

function now() {
  return new Date().toISOString();
}

function mapById<T extends { id: string }>(items: T[], id: string, patch: (item: T) => T) {
  return items.map((item) => (item.id === id ? patch(item) : item));
}

function activity(state: State, text: string, href: string): State {
  return {
    ...state,
    activity: [{ id: uid("ac"), at: now(), text, href }, ...state.activity].slice(0, 40),
  };
}

function history(actor: string, action: string, detail?: string): HistoryEvent {
  return { id: uid("hs"), at: now(), actor, action, detail };
}

function maybeRequest(state: State, product: Product): State {
  if (product.available >= product.threshold) return state;
  if (activeRequestFor(state, product.id)) return state;
  const request: PurchaseRequest = {
    id: nextRequestId(state),
    productId: product.id,
    quantity: suggestedQty(product),
    status: "pending_manager",
    source: "automatic",
    createdAt: now(),
    createdBy: "System",
    comments: [],
    history: [
      history("System", "Request created", "Available stock fell below the threshold."),
    ],
  };
  const next = {
    ...state,
    requests: [request, ...state.requests],
  };
  return activity(
    next,
    `System created ${request.id} for ${product.name}. Available stock is below ${product.threshold}.`,
    `/purchase-requests/${request.id}`,
  );
}

function nextRequestId(state: State) {
  const max = state.requests.reduce((highest, request) => {
    const value = Number(request.id.slice(3));
    return Number.isFinite(value) ? Math.max(highest, value) : highest;
  }, 2400);
  return `PR-${max + 1}`;
}

function actor(state: State) {
  const user = currentUser(state);
  if (!user || !user.active) return null;
  return user;
}

function reducer(state: State | null, action: Action): State | null {
  if (action.type === "hydrate") return action.state;
  if (action.type === "reset") {
    const seed = createSeed();
    return { ...seed, session: state?.session ?? null };
  }
  if (!state) return state;

  switch (action.type) {
    case "login": {
      const user = state.users.find((item) => item.id === action.userId && item.active);
      if (!user) return state;
      return { ...state, session: { userId: user.id } };
    }
    case "logout":
      return { ...state, session: null };
    case "adjustStock": {
      const user = actor(state);
      if (!user || !allows(user.role, "adjustStock")) return state;
      const product = state.products.find((item) => item.id === action.productId);
      if (!product) return state;
      const available = product.available + action.delta;
      if (!Number.isInteger(action.delta) || action.delta === 0 || available < 0) return state;
      const note = action.note.trim();
      if (!note) return state;
      const movement: Movement = {
        id: uid("mv"),
        productId: product.id,
        at: now(),
        kind: "adjustment",
        quantity: action.delta,
        note,
        actor: user.name,
      };
      let next: State = {
        ...state,
        products: mapById(state.products, product.id, (item) => ({ ...item, available })),
        movements: [movement, ...state.movements],
      };
      next = activity(
        next,
        `${user.name} adjusted ${product.name} by ${action.delta > 0 ? "+" : ""}${action.delta}.`,
        `/inventory/${product.id}`,
      );
      const updated = next.products.find((item) => item.id === product.id);
      return updated ? maybeRequest(next, updated) : next;
    }
    case "setThreshold": {
      const user = actor(state);
      if (!user || !allows(user.role, "setThreshold")) return state;
      if (!Number.isInteger(action.threshold) || action.threshold < 1) return state;
      const product = state.products.find((item) => item.id === action.productId);
      if (!product) return state;
      let next: State = {
        ...state,
        products: mapById(state.products, product.id, (item) => ({
          ...item,
          threshold: action.threshold,
        })),
      };
      next = activity(
        next,
        `${user.name} set the threshold for ${product.name} to ${action.threshold}.`,
        `/inventory/${product.id}`,
      );
      const updated = next.products.find((item) => item.id === product.id);
      return updated ? maybeRequest(next, updated) : next;
    }
    case "createRequest": {
      const user = actor(state);
      if (!user || !allows(user.role, "createRequest")) return state;
      const product = state.products.find((item) => item.id === action.productId);
      if (!product || activeRequestFor(state, product.id)) return state;
      if (!Number.isInteger(action.quantity) || action.quantity < 1) return state;
      const comment = action.comment.trim();
      const comments: Comment[] = comment
        ? [{ id: uid("cm"), at: now(), author: user.name, text: comment }]
        : [];
      const request: PurchaseRequest = {
        id: nextRequestId(state),
        productId: product.id,
        quantity: action.quantity,
        status: "pending_manager",
        source: "manual",
        createdAt: now(),
        createdBy: user.name,
        comments,
        history: [history(user.name, "Manual request created")],
      };
      const next = { ...state, requests: [request, ...state.requests] };
      return activity(
        next,
        `${user.name} created ${request.id} for ${product.name}.`,
        `/purchase-requests/${request.id}`,
      );
    }
    case "comment": {
      const user = actor(state);
      if (!user) return state;
      const text = action.text.trim();
      if (!text) return state;
      const request = state.requests.find((item) => item.id === action.requestId);
      if (!request) return state;
      const comment: Comment = { id: uid("cm"), at: now(), author: user.name, text };
      return {
        ...state,
        requests: mapById(state.requests, request.id, (item) => ({
          ...item,
          comments: [...item.comments, comment],
          history: [...item.history, history(user.name, "Comment added")],
        })),
      };
    }
    case "approve": {
      const user = actor(state);
      if (!user) return state;
      const request = state.requests.find((item) => item.id === action.requestId);
      if (!request || !canDecide(user.role, request.status)) return state;
      const nextStatus = request.status === "pending_manager" ? "pending_accounts" : "approved";
      const actionLabel =
        request.status === "pending_manager" ? "Approved by Manager" : "Approved by Accounts";
      const detail =
        nextStatus === "pending_accounts" ? "Sent to Accounts." : "Ready for procurement.";
      let next: State = {
        ...state,
        requests: mapById(state.requests, request.id, (item) => ({
          ...item,
          status: nextStatus,
          history: [...item.history, history(user.name, actionLabel, detail)],
        })),
      };
      const product = next.products.find((item) => item.id === request.productId);
      next = activity(
        next,
        `${user.name} approved ${request.id}${product ? ` for ${product.name}` : ""}. ${detail}`,
        `/purchase-requests/${request.id}`,
      );
      return next;
    }
    case "reject": {
      const user = actor(state);
      if (!user) return state;
      const reason = action.reason.trim();
      if (!reason) return state;
      const request = state.requests.find((item) => item.id === action.requestId);
      if (!request || !canDecide(user.role, request.status)) return state;
      const who = request.status === "pending_manager" ? "Manager" : "Accounts";
      let next: State = {
        ...state,
        requests: mapById(state.requests, request.id, (item) => ({
          ...item,
          status: "rejected",
          rejectionReason: reason,
          history: [...item.history, history(user.name, `Rejected by ${who}`, reason)],
        })),
      };
      const product = next.products.find((item) => item.id === request.productId);
      return activity(
        next,
        `${user.name} rejected ${request.id}${product ? ` for ${product.name}` : ""}.`,
        `/purchase-requests/${request.id}`,
      );
    }
    case "saveSupplier": {
      const user = actor(state);
      if (!user || !allows(user.role, "supplier")) return state;
      const name = action.supplier.name.trim();
      const email = action.supplier.email.trim();
      if (!name || !email) return state;
      if (action.supplier.id) {
        const id = action.supplier.id;
        return activity(
          {
            ...state,
            suppliers: mapById(state.suppliers, id, (item) => ({
              ...item,
              ...action.supplier,
              id,
              name,
              email,
            })),
          },
          `${user.name} updated supplier ${name}.`,
          "/suppliers",
        );
      }
      const id = nextNumeric(state.suppliers.map((item) => item.id), "SUP");
      const supplier: Supplier = {
        id,
        name,
        contact: action.supplier.contact.trim(),
        email,
        phone: action.supplier.phone.trim(),
        address: action.supplier.address.trim(),
        leadDays: Math.max(1, Math.round(action.supplier.leadDays) || 1),
        createdAt: now(),
      };
      return activity(
        { ...state, suppliers: [...state.suppliers, supplier] },
        `${user.name} added supplier ${name}.`,
        "/suppliers",
      );
    }
    case "createOrder": {
      const user = actor(state);
      if (!user || !allows(user.role, "order")) return state;
      if (!action.lines.length || !action.expectedDelivery) return state;
      const supplier = state.suppliers.find((item) => item.id === action.supplierId);
      if (!supplier) return state;
      const lines: OrderLine[] = [];
      for (const line of action.lines) {
        const request = state.requests.find((item) => item.id === line.requestId);
        const product = state.products.find((item) => item.id === line.productId);
        if (!request || !product || request.productId !== product.id) return state;
        if (request.status !== "approved" || request.orderId) return state;
        if (product.supplierId !== supplier.id) return state;
        if (!Number.isInteger(line.quantity) || line.quantity < 1) return state;
        if (!Number.isFinite(line.unitPrice) || line.unitPrice <= 0) return state;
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
        id: action.id,
        supplierId: supplier.id,
        status: "open",
        expectedDelivery: action.expectedDelivery,
        createdAt: now(),
        createdBy: user.name,
        notes: action.notes.trim(),
        lines,
      };
      const linked = new Map(lines.map((line) => [line.requestId, order.id]));
      let next: State = {
        ...state,
        orders: [order, ...state.orders],
        products: state.products.map((product) => {
          const line = lines.find((item) => item.productId === product.id);
          return line ? { ...product, incoming: product.incoming + line.quantity } : product;
        }),
        requests: state.requests.map((request) => {
          const orderId = linked.get(request.id);
          if (!orderId) return request;
          return {
            ...request,
            orderId,
            history: [...request.history, history(user.name, `Purchase order ${order.id} created`)],
          };
        }),
      };
      return activity(
        next,
        `${user.name} created ${order.id} for ${supplier.name}.`,
        `/purchase-orders/${order.id}`,
      );
    }
    case "cancelOrder": {
      const user = actor(state);
      if (!user || !allows(user.role, "order")) return state;
      const order = state.orders.find((item) => item.id === action.orderId);
      if (!order || order.status !== "open") return state;
      let next: State = {
        ...state,
        orders: mapById(state.orders, order.id, (item) => ({ ...item, status: "cancelled" })),
        products: state.products.map((product) => {
          const line = order.lines.find((item) => item.productId === product.id);
          if (!line) return product;
          return { ...product, incoming: Math.max(0, product.incoming - line.quantity) };
        }),
        requests: state.requests.map((request) => {
          if (request.orderId !== order.id) return request;
          return {
            ...request,
            orderId: undefined,
            history: [
              ...request.history,
              history(user.name, `Order ${order.id} cancelled`, "Request can be ordered again."),
            ],
          };
        }),
      };
      return activity(next, `${user.name} cancelled ${order.id}.`, `/purchase-orders/${order.id}`);
    }
    case "recordDelivery": {
      const user = actor(state);
      if (!user || !allows(user.role, "receive")) return state;
      const order = state.orders.find((item) => item.id === action.orderId);
      if (!order || order.status === "cancelled" || order.status === "completed") return state;
      if (!action.lines.length) return state;
      for (const line of action.lines) {
        const orderLine = order.lines.find((item) => item.productId === line.productId);
        if (!orderLine) return state;
        if (line.delivered < 1) return state;
        if (line.accepted < 0 || line.damaged < 0) return state;
        if (line.accepted + line.damaged !== line.delivered) return state;
        if (line.delivered > lineOutstanding(orderLine)) return state;
      }
      const receipt: Receipt = {
        id: action.id,
        orderId: order.id,
        status: "awaiting_verification",
        recordedAt: now(),
        recordedBy: user.name,
        documentName: action.documentName.trim(),
        note: action.note.trim(),
        lines: action.lines,
      };
      const received = new Map(action.lines.map((line) => [line.productId, line.delivered]));
      const updated: PurchaseOrder = {
        ...order,
        lines: order.lines.map((line) => ({
          ...line,
          received: line.received + (received.get(line.productId) ?? 0),
        })),
      };
      updated.status = deriveOrderStatus(updated);
      let next: State = {
        ...state,
        orders: mapById(state.orders, order.id, () => updated),
        receipts: [receipt, ...state.receipts],
      };
      return activity(
        next,
        `${user.name} recorded ${receipt.id} for ${order.id}. Stock is unchanged until verification.`,
        "/receiving?filter_by=Status.AwaitingVerification&per_page=25&sort_column=created_time&sort_order=D",
      );
    }
    case "verifyReceipt": {
      const user = actor(state);
      if (!user || !allows(user.role, "receive")) return state;
      const receipt = state.receipts.find((item) => item.id === action.receiptId);
      if (!receipt || receipt.status !== "awaiting_verification") return state;
      const order = state.orders.find((item) => item.id === receipt.orderId);
      if (!order) return state;
      const acceptedByProduct = new Map(receipt.lines.map((line) => [line.productId, line]));
      const updated: PurchaseOrder = {
        ...order,
        lines: order.lines.map((line) => {
          const receiptLine = acceptedByProduct.get(line.productId);
          if (!receiptLine) return line;
          return {
            ...line,
            accepted: line.accepted + receiptLine.accepted,
            damaged: line.damaged + receiptLine.damaged,
          };
        }),
      };
      updated.status = deriveOrderStatus(updated);
      const movements: Movement[] = receipt.lines
        .filter((line) => line.accepted > 0)
        .map((line) => ({
          id: uid("mv"),
          productId: line.productId,
          at: now(),
          kind: "receipt" as const,
          quantity: line.accepted,
          note: `Verified ${receipt.id}. Accepted ${line.accepted}, damaged ${line.damaged}.`,
          actor: user.name,
        }));
      let next: State = {
        ...state,
        orders: mapById(state.orders, order.id, () => updated),
        receipts: mapById(state.receipts, receipt.id, (item) => ({
          ...item,
          status: "verified",
          verifiedAt: now(),
          verifiedBy: user.name,
        })),
        products: state.products.map((product) => {
          const line = acceptedByProduct.get(product.id);
          if (!line) return product;
          return {
            ...product,
            available: product.available + line.accepted,
            incoming: Math.max(0, product.incoming - line.accepted - line.damaged),
          };
        }),
        movements: [...movements, ...state.movements],
      };
      const stockNote = receipt.lines
        .filter((line) => line.accepted > 0)
        .map((line) => {
          const product = state.products.find((item) => item.id === line.productId);
          return `${product?.name ?? "item"} +${line.accepted}`;
        })
        .join(", ");
      return activity(
        next,
        `${user.name} verified ${receipt.id}. ${stockNote || "No accepted units."}`,
        `/purchase-orders/${order.id}`,
      );
    }
    case "saveUser": {
      const user = actor(state);
      if (!user || !allows(user.role, "admin")) return state;
      const name = action.user.name.trim();
      const email = action.user.email.trim().toLowerCase();
      if (!name || !email) return state;
      const duplicate = state.users.some(
        (item) => item.email.toLowerCase() === email && item.id !== action.user.id,
      );
      if (duplicate) return state;
      if (action.user.id) {
        if (action.user.id === user.id && action.user.role !== user.role) return state;
        return {
          ...state,
          users: mapById(state.users, action.user.id, (item) => ({
            ...item,
            name,
            email,
            role: action.user.role,
          })),
        };
      }
      const created: User = {
        id: nextNumeric(state.users.map((item) => item.id), "USR"),
        name,
        email,
        role: action.user.role,
        active: true,
      };
      return activity(
        { ...state, users: [...state.users, created] },
        `${user.name} added ${name} as ${created.role}.`,
        "/admin",
      );
    }
    case "setUserActive": {
      const user = actor(state);
      if (!user || !allows(user.role, "admin")) return state;
      if (action.userId === user.id) return state;
      return {
        ...state,
        users: mapById(state.users, action.userId, (item) => ({
          ...item,
          active: action.active,
        })),
      };
    }
    case "updateSettings": {
      const user = actor(state);
      if (!user || !allows(user.role, "admin")) return state;
      const warehouseName = action.warehouseName.trim();
      if (!warehouseName || !Number.isInteger(action.defaultThreshold) || action.defaultThreshold < 1) {
        return state;
      }
      return {
        ...state,
        settings: { warehouseName, defaultThreshold: action.defaultThreshold },
      };
    }
    case "applyThreshold": {
      const user = actor(state);
      if (!user || !allows(user.role, "admin")) return state;
      const threshold = state.settings.defaultThreshold;
      let next: State = {
        ...state,
        products: state.products.map((product) => ({ ...product, threshold })),
      };
      next = activity(
        next,
        `${user.name} set every product threshold to ${threshold}.`,
        "/admin",
      );
      for (const product of next.products) {
        next = maybeRequest(next, product);
      }
      return next;
    }
    default:
      return state;
  }
}

function nextNumeric(ids: string[], prefix: string) {
  const max = ids.reduce((highest, id) => {
    const value = Number(id.slice(prefix.length + 1));
    return Number.isFinite(value) ? Math.max(highest, value) : highest;
  }, 0);
  return `${prefix}-${max + 1}`;
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(reducer, null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved) as { version?: number; state?: State };
        if (parsed.version === 1 && parsed.state) {
          dispatch({ type: "hydrate", state: parsed.state });
          setReady(true);
          return;
        }
      } catch {
        // Fall through to the sample warehouse.
      }
    }
    dispatch({ type: "hydrate", state: createSeed() });
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready || !state) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, state }));
  }, [ready, state]);

  return (
    <StoreContext.Provider value={{ state, ready, dispatch }}>{children}</StoreContext.Provider>
  );
}

export function useStore() {
  const value = useContext(StoreContext);
  if (!value) throw new Error("useStore must be used within StoreProvider");
  return value;
}

export type { Action, Role };
