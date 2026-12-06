import type {
  Designation,
  EscalationCase,
  OrderLine,
  OrderStatus,
  PurchaseOrder,
  PurchaseRequest,
  Quotation,
  Receipt,
  RequestStatus,
  Role,
  SalesOrder,
  SalesOrderStatus,
  State,
  Tone,
  User,
  WorkflowStep,
} from "@/lib/types";

export const ROLE_LABEL: Record<Role, string> = {
  warehouse: "Stock / Receiving",
  verifier: "Authorized Verifier",
  manager: "Manager",
  accounts: "Accounts",
  procurement: "Procurement",
  admin: "Administrator",
};

export interface NavItem {
  href: string;
  label: string;
  group: "main" | "inventory" | "sales" | "purchases" | "reports" | "system";
  roles: Role[];
  /** When set, restricts visibility to these designations (Super Admin always sees all). */
  designations?: string[];
}

export const NAV: NavItem[] = [
  {
    href: "/dashboard",
    label: "Home / Overview",
    group: "main",
    roles: ["warehouse", "verifier", "manager", "accounts", "procurement", "admin"],
  },
  {
    href: "/inventory",
    label: "Items & Stock",
    group: "inventory",
    roles: ["warehouse", "verifier", "manager", "procurement", "admin"],
  },
  {
    href: "/transfers",
    label: "Warehouse Transfers",
    group: "inventory",
    roles: ["warehouse", "verifier", "manager", "procurement", "admin"],
    designations: ["DES-WH", "DES-VER", "DES-OPS", "DES-ADMIN"],
  },
  {
    href: "/customers",
    label: "Customers",
    group: "sales",
    roles: ["warehouse", "verifier", "manager", "accounts", "procurement", "admin"],
    designations: ["DES-CS", "DES-OPS", "DES-MKT", "DES-MKTM", "DES-ACC", "DES-ADMIN"],
  },
  {
    href: "/sales-orders",
    label: "Sales Orders",
    group: "sales",
    roles: ["warehouse", "verifier", "manager", "accounts", "procurement", "admin"],
    designations: ["DES-CS", "DES-OPS", "DES-WH", "DES-ACC", "DES-MKTP", "DES-ADMIN"],
  },
  {
    href: "/shipments",
    label: "Packages & Shipments",
    group: "sales",
    roles: ["warehouse", "verifier", "manager", "accounts", "procurement", "admin"],
    designations: ["DES-OPS", "DES-WH", "DES-CS", "DES-ADMIN"],
  },
  {
    href: "/invoices",
    label: "Invoices & Bills",
    group: "sales",
    roles: ["manager", "accounts", "procurement", "admin"],
    designations: ["DES-ACC", "DES-GM", "DES-ADMIN"],
  },
  {
    href: "/escalations",
    label: "Low-Stock Flow",
    group: "sales",
    roles: ["warehouse", "verifier", "manager", "accounts", "procurement", "admin"],
    designations: ["DES-CS", "DES-OPS", "DES-PROC", "DES-MKTM", "DES-ACC", "DES-GM", "DES-ADMIN"],
  },
  {
    href: "/purchase-requests",
    label: "Purchase Requests",
    group: "purchases",
    roles: ["warehouse", "manager", "accounts", "procurement", "admin"],
    designations: ["DES-OPS", "DES-PROC", "DES-MKTM", "DES-ACC", "DES-GM", "DES-ADMIN"],
  },
  {
    href: "/approvals",
    label: "Approvals",
    group: "purchases",
    roles: ["procurement", "manager", "accounts", "admin"],
    designations: ["DES-PROC", "DES-MKTM", "DES-ACC", "DES-GM", "DES-ADMIN"],
  },
  {
    href: "/suppliers",
    label: "Vendors & Quotes",
    group: "purchases",
    roles: ["accounts", "procurement", "admin"],
  },
  {
    href: "/purchase-orders",
    label: "Purchase Orders",
    group: "purchases",
    roles: ["warehouse", "verifier", "accounts", "procurement", "admin"],
  },
  {
    href: "/receiving",
    label: "Purchase Receives",
    group: "purchases",
    roles: ["warehouse", "verifier", "procurement", "accounts", "admin"],
  },
  {
    href: "/notifications",
    label: "Alerts & History",
    group: "reports",
    roles: ["warehouse", "verifier", "manager", "accounts", "procurement", "admin"],
  },
  {
    href: "/admin",
    label: "Administration",
    group: "system",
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
  | "verify"
  | "salesOrder"
  | "admin";

const ABILITIES: Record<Ability, Role[]> = {
  adjustStock: ["warehouse", "admin"],
  setThreshold: ["manager", "admin"],
  createRequest: ["warehouse", "manager", "admin"],
  supplier: ["procurement", "admin"],
  order: ["procurement", "admin"],
  receive: ["warehouse", "admin"],
  verify: ["verifier", "admin"],
  salesOrder: ["warehouse", "manager", "admin"],
  admin: ["admin"],
};

export function allows(role: Role, ability: Ability) {
  return ABILITIES[ability].includes(role);
}

/**
 * Strict Business Guide approval sequence:
 * Manager first, Accounts second. Accounts cannot approve before Manager.
 */
export function canDecide(role: Role, status: RequestStatus) {
  if (status === "pending_procurement") return role === "procurement" || role === "admin";
  if (status === "pending_manager") return role === "manager" || role === "admin";
  if (status === "pending_accounts") return role === "accounts" || role === "admin";
  return false;
}

/**
 * Separation of duties: the person who recorded a receipt cannot verify their own receipt.
 */
export function canVerifyReceipt(user: { id: string; role: Role }, receipt: Receipt) {
  if (receipt.status !== "awaiting_verification") return false;
  if (!allows(user.role, "verify")) return false;
  return receipt.recordedById !== user.id;
}

export const REQUEST_META: Record<RequestStatus, { label: string; tone: Tone }> = {
  pending_procurement: { label: "Pending Procurement", tone: "warn" },
  pending_manager: { label: "Pending Operation / Manager", tone: "info" },
  pending_accounts: { label: "Pending Accounts", tone: "info" },
  approved: { label: "Approved", tone: "good" },
  rejected: { label: "Not Available / Rejected", tone: "bad" },
};

export const ORDER_META: Record<OrderStatus, { label: string; tone: Tone }> = {
  open: { label: "Open", tone: "info" },
  partial: { label: "Partially Received", tone: "warn" },
  completed: { label: "Completed", tone: "good" },
  cancelled: { label: "Cancelled", tone: "bad" },
};

export const SALES_ORDER_META: Record<SalesOrderStatus, { label: string; tone: Tone }> = {
  confirmed: { label: "Confirmed", tone: "info" },
  out_of_stock_hold: { label: "Out of Stock · Escalated", tone: "bad" },
  packed: { label: "Packed", tone: "warn" },
  shipped: { label: "Shipped", tone: "info" },
  delivered: { label: "Delivered", tone: "good" },
  cancelled: { label: "Cancelled", tone: "bad" },
};

export function findDesignation(state: State, designationId?: string): Designation | undefined {
  if (!designationId) return undefined;
  return state.designations.find((d) => d.id === designationId);
}

export function canActOnEscalation(user: User, item: EscalationCase, workflowSteps?: WorkflowStep[]): boolean {
  if (item.status !== "open") return false;
  if (user.role === "admin" || user.designationId === "DES-ADMIN") return true;
  if (user.designationId === item.currentDesignationId) return true;
  const step = workflowSteps?.[item.currentStepIndex] ?? workflowSteps?.find((s) => s.id === item.currentStepId);
  return Boolean(step?.visibleDesignationIds?.includes(user.designationId));
}

export function salesOrderTotal(order: SalesOrder) {
  return order.lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);
}

export function salesOrderUnits(order: SalesOrder) {
  return order.lines.reduce((sum, line) => sum + line.quantity, 0);
}

export function currentUser(state: State) {
  if (!state.session) return null;
  return state.users.find((user) => user.id === state.session?.userId) ?? null;
}

export function findProduct(state: State, id: string) {
  return state.products.find((product) => product.id === id);
}

export function findSupplier(state: State, id?: string) {
  if (!id) return undefined;
  return state.suppliers.find((supplier) => supplier.id === id);
}

export function findQuotation(state: State, id?: string): Quotation | undefined {
  if (!id) return undefined;
  return state.quotations.find((q) => q.id === id);
}

export function latestQuotationFor(state: State, productId: string, supplierId?: string) {
  return state.quotations
    .filter((q) => q.productId === productId && (!supplierId || q.supplierId === supplierId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
}

/**
 * Business Guide trigger:
 * At exactly threshold (20), stock is OK (no request).
 * At threshold - 1 (19) or fewer, stock is low. At 0, out of stock.
 */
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

/**
 * Duplicate control: one open request per product and stock location.
 */
export function activeRequestFor(state: State, productId: string, location?: string) {
  const product = findProduct(state, productId);
  const loc = location ?? product?.location;
  return state.requests.find(
    (request) =>
      request.productId === productId &&
      (!loc || request.location === loc) &&
      isOpenRequest(request, state.orders),
  );
}

export function suggestedQty(product: { available: number; threshold: number; reorderQuantity?: number }) {
  if (product.reorderQuantity && product.reorderQuantity > 0) return product.reorderQuantity;
  return Math.max(product.threshold * 2 - product.available, product.threshold);
}

/**
 * Business Guide p.3:
 * Still outstanding = Ordered minus Accepted (verified).
 * Example: Ordered 50, Delivered 30, Accepted 27, Rejected 3 -> Outstanding = 23.
 */
export function lineOutstanding(line: OrderLine) {
  return Math.max(0, line.quantity - line.accepted);
}

export function orderOutstanding(order: PurchaseOrder) {
  return order.lines.reduce((sum, line) => sum + lineOutstanding(line), 0);
}

export function orderTotal(order: PurchaseOrder) {
  return order.lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);
}

/**
 * Business Guide p.3:
 * Complete the order ONLY when the approved quantity has been accepted and verified.
 */
export function orderIsComplete(order: PurchaseOrder) {
  return order.lines.every((line) => line.accepted >= line.quantity);
}

export function deriveOrderStatus(order: PurchaseOrder): OrderStatus {
  if (order.status === "cancelled") return "cancelled";
  if (orderIsComplete(order)) return "completed";
  if (order.lines.some((line) => line.received > 0 || line.accepted > 0 || line.damaged > 0)) {
    return "partial";
  }
  return "open";
}

export function hasReceiptActivity(state: State, orderId: string) {
  return state.receipts.some((receipt) => receipt.orderId === orderId);
}

export function isOrderOverdue(order: PurchaseOrder) {
  if (order.status === "completed" || order.status === "cancelled") return false;
  const due = new Date(order.expectedDelivery).getTime();
  return Number.isFinite(due) && due < Date.now();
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

export function navFor(role: Role, designationId?: string) {
  if (role === "admin" || designationId === "DES-ADMIN") {
    return NAV.filter((item) => item.roles.includes(role));
  }
  return NAV.filter((item) => {
    if (!item.roles.includes(role)) return false;
    if (designationId && item.designations && !item.designations.includes(designationId)) {
      return false;
    }
    return true;
  });
}

export function isActivePath(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}
