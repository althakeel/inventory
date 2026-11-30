import type {
  OrderLine,
  OrderStatus,
  PurchaseOrder,
  PurchaseRequest,
  RequestStatus,
  Role,
  State,
  Tone,
} from "@/lib/types";

export const ROLE_LABEL: Record<Role, string> = {
  warehouse: "Warehouse",
  manager: "Manager",
  accounts: "Accounts",
  procurement: "Procurement",
  admin: "Administrator",
};

export interface NavItem {
  href: string;
  label: string;
  roles: Role[];
}

export const NAV: NavItem[] = [
  {
    href: "/dashboard",
    label: "Dashboard",
    roles: ["warehouse", "manager", "accounts", "procurement", "admin"],
  },
  {
    href: "/inventory",
    label: "Inventory",
    roles: ["warehouse", "manager", "admin"],
  },
  {
    href: "/purchase-requests",
    label: "Purchase Requests",
    roles: ["manager", "procurement", "admin"],
  },
  {
    href: "/approvals",
    label: "My Approvals",
    roles: ["manager", "accounts", "admin"],
  },
  {
    href: "/suppliers",
    label: "Suppliers",
    roles: ["procurement", "admin"],
  },
  {
    href: "/purchase-orders",
    label: "Purchase Orders",
    roles: ["accounts", "procurement", "admin"],
  },
  {
    href: "/receiving",
    label: "Receiving",
    roles: ["warehouse", "admin"],
  },
  {
    href: "/admin",
    label: "Administration",
    roles: ["admin"],
  },
];

export type Ability =
  | "adjustStock"
  | "setThreshold"
  | "createRequest"
  | "supplier"
  | "order"
  | "receive"
  | "admin";

const ABILITIES: Record<Ability, Role[]> = {
  adjustStock: ["warehouse", "admin"],
  setThreshold: ["warehouse", "manager", "admin"],
  createRequest: ["warehouse", "manager", "admin"],
  supplier: ["procurement", "admin"],
  order: ["procurement", "admin"],
  receive: ["warehouse", "admin"],
  admin: ["admin"],
};

export function allows(role: Role, ability: Ability) {
  return ABILITIES[ability].includes(role);
}

export function canDecide(role: Role, status: RequestStatus) {
  if (status === "pending_manager") return role === "manager" || role === "admin";
  if (status === "pending_accounts") return role === "accounts" || role === "admin";
  return false;
}

export const REQUEST_META: Record<RequestStatus, { label: string; tone: Tone }> = {
  pending_manager: { label: "Pending Manager", tone: "warn" },
  pending_accounts: { label: "Pending Accounts", tone: "info" },
  approved: { label: "Approved", tone: "good" },
  rejected: { label: "Rejected", tone: "bad" },
};

export const ORDER_META: Record<OrderStatus, { label: string; tone: Tone }> = {
  open: { label: "Open", tone: "info" },
  partial: { label: "Partially Received", tone: "warn" },
  completed: { label: "Completed", tone: "good" },
  cancelled: { label: "Cancelled", tone: "bad" },
};

export function currentUser(state: State) {
  if (!state.session) return null;
  return state.users.find((user) => user.id === state.session?.userId) ?? null;
}

export function findProduct(state: State, id: string) {
  return state.products.find((product) => product.id === id);
}

export function findSupplier(state: State, id: string) {
  return state.suppliers.find((supplier) => supplier.id === id);
}

export function stockLevel(product: { available: number; threshold: number }) {
  if (product.available <= 0) return "out" as const;
  if (product.available < product.threshold) return "low" as const;
  return "ok" as const;
}

export function stockMeta(level: ReturnType<typeof stockLevel>) {
  if (level === "out") return { label: "Out of stock", tone: "bad" as const };
  if (level === "low") return { label: "Low stock", tone: "warn" as const };
  return { label: "In stock", tone: "good" as const };
}

export function isOpenRequest(request: PurchaseRequest, orders: PurchaseOrder[]) {
  if (request.status === "rejected") return false;
  if (request.orderId) {
    const order = orders.find((item) => item.id === request.orderId);
    if (!order || order.status === "completed" || order.status === "cancelled") {
      return false;
    }
  }
  return (
    request.status === "pending_manager" ||
    request.status === "pending_accounts" ||
    request.status === "approved"
  );
}

export function activeRequestFor(state: State, productId: string) {
  return state.requests.find(
    (request) =>
      request.productId === productId && isOpenRequest(request, state.orders),
  );
}

export function suggestedQty(product: { available: number; threshold: number }) {
  return Math.max(product.threshold * 2 - product.available, product.threshold);
}

export function lineOutstanding(line: OrderLine) {
  return Math.max(0, line.quantity - line.received);
}

export function orderOutstanding(order: PurchaseOrder) {
  return order.lines.reduce((sum, line) => sum + lineOutstanding(line), 0);
}

export function orderTotal(order: PurchaseOrder) {
  return order.lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);
}

export function orderIsComplete(order: PurchaseOrder) {
  return order.lines.every((line) => line.accepted + line.damaged >= line.quantity);
}

export function deriveOrderStatus(order: PurchaseOrder): OrderStatus {
  if (order.status === "cancelled") return "cancelled";
  if (orderIsComplete(order)) return "completed";
  if (order.lines.some((line) => line.received > 0 || line.accepted > 0)) {
    return "partial";
  }
  return "open";
}

export function nextCode(ids: string[], prefix: string) {
  const max = ids.reduce((highest, id) => {
    const value = Number(id.slice(prefix.length + 1));
    return Number.isFinite(value) ? Math.max(highest, value) : highest;
  }, 0);
  return `${prefix}-${max + 1}`;
}

export function approvalQueue(state: State, role: Role) {
  return state.requests.filter((request) => canDecide(role, request.status));
}

export function navFor(role: Role) {
  return NAV.filter((item) => item.roles.includes(role));
}

export function isActivePath(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}
