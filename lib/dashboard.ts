import type { Role, State } from "@/lib/types";
import { formatNumber } from "@/lib/format";
import {
  approvalQueue,
  findProduct,
  findSupplier,
  ORDER_META,
  orderOutstanding,
  orderTotal,
  REQUEST_META,
  stockLevel,
  stockMeta,
} from "@/lib/model";

export interface DashStat {
  label: string;
  value: string;
  hint: string;
  href: string;
  tone: "ink" | "warn" | "bad" | "good" | "info";
}

export interface DashRow {
  key: string;
  title: string;
  meta: string;
  href: string;
  badge?: string;
  tone?: "good" | "warn" | "bad" | "info" | "neutral";
}

export interface DashPanel {
  title: string;
  href: string;
  linkLabel: string;
  empty: string;
  rows: DashRow[];
}

const ROLE_COPY: Record<Role, string> = {
  warehouse:
    "Low stock, deliveries still to arrive, and receipts recorded for inspection.",
  verifier:
    "Goods receipts waiting for authorized verification before accepted stock is posted.",
  manager:
    "Products under the threshold and requests waiting for your approval.",
  accounts:
    "Requests waiting for Accounts, and the value of open purchase orders.",
  procurement:
    "Approved requests that still need an order, and orders that are not fully received.",
  admin: "The full warehouse picture: stock, approvals, orders, and receiving.",
};

export function dashboardCopy(role: Role) {
  return ROLE_COPY[role];
}

export function buildDashboard(state: State, role: Role): {
  stats: DashStat[];
  panels: DashPanel[];
} {
  const low = state.products.filter((product) => stockLevel(product) === "low");
  const out = state.products.filter((product) => stockLevel(product) === "out");
  const mine = approvalQueue(state, role);
  const pendingManager = state.requests.filter((request) => request.status === "pending_manager");
  const pendingAccounts = state.requests.filter((request) => request.status === "pending_accounts");
  const readyToOrder = state.requests.filter(
    (request) => request.status === "approved" && !request.orderId,
  );
  const openOrders = state.orders.filter((order) => order.status === "open" || order.status === "partial");
  const awaitingDelivery = state.orders.filter(
    (order) => (order.status === "open" || order.status === "partial") && orderOutstanding(order) > 0,
  );
  const awaitingVerify = state.receipts.filter((receipt) => receipt.status === "awaiting_verification");

  const lowRows: DashRow[] = low.slice(0, 5).map((product) => ({
    key: product.id,
    title: product.name,
    meta: `${product.sku} · ${product.available} available · threshold ${product.threshold}`,
    href: `/inventory/${product.id}`,
    badge: stockMeta("low").label,
    tone: "warn",
  }));

  const outRows: DashRow[] = out.slice(0, 4).map((product) => ({
    key: product.id,
    title: product.name,
    meta: `${product.sku} · nothing available`,
    href: `/inventory/${product.id}`,
    badge: "Out of stock",
    tone: "bad",
  }));

  const approvalRows = (role === "admin" ? [...pendingManager, ...pendingAccounts] : mine)
    .slice(0, 5)
    .map((request) => {
      const product = findProduct(state, request.productId);
      const meta = REQUEST_META[request.status];
      return {
        key: request.id,
        title: product?.name ?? request.id,
        meta: `${request.id} · ${request.quantity} ${product?.unit ?? "units"} · ${request.source}`,
        href: `/purchase-requests/${request.id}`,
        badge: meta.label,
        tone: meta.tone,
      };
    });

  const orderRows: DashRow[] = openOrders.slice(0, 5).map((order) => {
    const supplier = findSupplier(state, order.supplierId);
    const meta = ORDER_META[order.status];
    return {
      key: order.id,
      title: `${order.id} · ${supplier?.name ?? "Supplier"}`,
      meta: `${formatNumber(orderOutstanding(order))} outstanding · ${order.expectedDelivery}`,
      href: `/purchase-orders/${order.id}`,
      badge: meta.label,
      tone: meta.tone,
    };
  });

  const deliveryRows: DashRow[] = awaitingDelivery.slice(0, 5).map((order) => {
    const supplier = findSupplier(state, order.supplierId);
    return {
      key: order.id,
      title: `${order.id} · ${supplier?.name ?? "Supplier"}`,
      meta: `${formatNumber(orderOutstanding(order))} units still to arrive`,
      href: `/receiving/record/${order.id}`,
      badge: "Awaiting delivery",
      tone: "info",
    };
  });

  const verifyRows: DashRow[] = awaitingVerify.slice(0, 5).map((receipt) => ({
    key: receipt.id,
    title: `${receipt.id} · ${receipt.orderId}`,
    meta: `Recorded by ${receipt.recordedBy}. Stock has not increased yet.`,
    href: "/receiving?filter_by=Status.AwaitingVerification&per_page=25&sort_column=created_time&sort_order=D",
    badge: "Awaiting verification",
    tone: "warn",
  }));

  const readyRows: DashRow[] = readyToOrder.slice(0, 5).map((request) => {
    const product = findProduct(state, request.productId);
    return {
      key: request.id,
      title: product?.name ?? request.id,
      meta: `${request.id} · ${request.quantity} ${product?.unit ?? "units"} approved`,
      href: `/purchase-orders/new?request=${request.id}`,
      badge: "Needs an order",
      tone: "good",
    };
  });

  const activityRows: DashRow[] = state.activity.slice(0, 6).map((item) => ({
    key: item.id,
    title: item.text,
    meta: new Date(item.at).toLocaleString("en-GB", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }),
    href: item.href,
  }));

  const activityPanel: DashPanel = {
    title: "Recent activity",
    href: "/dashboard",
    linkLabel: "",
    empty: "Nothing has been recorded yet.",
    rows: activityRows,
  };

  if (role === "accounts") {
    const openValue = state.orders
      .filter((order) => order.status === "open" || order.status === "partial")
      .reduce((sum, order) => sum + orderTotal(order), 0);
    return {
      stats: [
        { label: "Waiting on you", value: String(mine.length), hint: "Pending Accounts", href: "/approvals", tone: mine.length ? "warn" : "ink" },
        { label: "Open order value", value: formatAed(openValue), hint: "Open and partially received", href: "/purchase-orders?filter_by=Status.Open&per_page=25&sort_column=created_time&sort_order=D", tone: "ink" },
        { label: "Approved, not ordered", value: String(readyToOrder.length), hint: "Passed Accounts, no order yet", href: "/purchase-requests?filter_by=Status.Approved&per_page=25&sort_column=created_time&sort_order=D", tone: readyToOrder.length ? "good" : "ink" },
        { label: "Awaiting verification", value: String(awaitingVerify.length), hint: "Stock increases after this step", href: "/receiving?filter_by=Status.AwaitingVerification&per_page=25&sort_column=created_time&sort_order=D", tone: awaitingVerify.length ? "warn" : "ink" },
      ],
      panels: [
        { title: "Approvals waiting on Accounts", href: "/approvals", linkLabel: "Open queue", empty: "Nothing is waiting on Accounts.", rows: approvalRows },
        { title: "Open purchase orders", href: "/purchase-orders?filter_by=Status.Open&per_page=25&sort_column=created_time&sort_order=D", linkLabel: "View orders", empty: "No open orders.", rows: orderRows },
        activityPanel,
      ],
    };
  }

  if (role === "procurement") {
    return {
      stats: [
        { label: "Ready to order", value: String(readyToOrder.length), hint: "Approved, no purchase order yet", href: "/purchase-requests?filter_by=Status.Approved&per_page=25&sort_column=created_time&sort_order=D", tone: readyToOrder.length ? "warn" : "good" },
        { label: "Open orders", value: String(state.orders.filter((order) => order.status === "open").length), hint: "Nothing received yet", href: "/purchase-orders?filter_by=Status.Open&per_page=25&sort_column=created_time&sort_order=D", tone: "ink" },
        { label: "Partially received", value: String(state.orders.filter((order) => order.status === "partial").length), hint: "Still have outstanding units", href: "/purchase-orders?filter_by=Status.Partial&per_page=25&sort_column=created_time&sort_order=D", tone: "warn" },
        { label: "Awaiting delivery", value: String(awaitingDelivery.length), hint: "Orders with units still to arrive", href: "/receiving?filter_by=Status.AwaitingDelivery&per_page=25&sort_column=created_time&sort_order=D", tone: "info" },
      ],
      panels: [
        { title: "Approved requests to order", href: "/purchase-requests?filter_by=Status.Approved&per_page=25&sort_column=created_time&sort_order=D", linkLabel: "View requests", empty: "Every approved request already has an order.", rows: readyRows },
        { title: "Orders still open", href: "/purchase-orders", linkLabel: "View orders", empty: "No open or partial orders.", rows: orderRows },
        activityPanel,
      ],
    };
  }

  if (role === "warehouse") {
    return {
      stats: [
        { label: "Low stock", value: String(low.length), hint: "Above zero and under the threshold", href: "/inventory?filter_by=Status.Low&per_page=25&sort_column=created_time&sort_order=D", tone: low.length ? "warn" : "good" },
        { label: "Out of stock", value: String(out.length), hint: "Nothing available to sell", href: "/inventory?filter_by=Status.Out&per_page=25&sort_column=created_time&sort_order=D", tone: out.length ? "bad" : "good" },
        { label: "Awaiting delivery", value: String(awaitingDelivery.length), hint: "Record these when they arrive", href: "/receiving?filter_by=Status.AwaitingDelivery&per_page=25&sort_column=created_time&sort_order=D", tone: "ink" },
        { label: "Awaiting verification", value: String(awaitingVerify.length), hint: "Stock does not increase until you verify", href: "/receiving?filter_by=Status.AwaitingVerification&per_page=25&sort_column=created_time&sort_order=D", tone: awaitingVerify.length ? "warn" : "ink" },
      ],
      panels: [
        { title: "Low stock", href: "/inventory?filter_by=Status.Low&per_page=25&sort_column=created_time&sort_order=D", linkLabel: "Open inventory", empty: "No products are under the threshold.", rows: lowRows },
        { title: "Deliveries to record", href: "/receiving?filter_by=Status.AwaitingDelivery&per_page=25&sort_column=created_time&sort_order=D", linkLabel: "Open receiving", empty: "No outstanding deliveries.", rows: deliveryRows },
        { title: "Receipts to verify", href: "/receiving?filter_by=Status.AwaitingVerification&per_page=25&sort_column=created_time&sort_order=D", linkLabel: "Verify", empty: "No receipts are waiting.", rows: verifyRows },
        { title: "Out of stock", href: "/inventory?filter_by=Status.Out&per_page=25&sort_column=created_time&sort_order=D", linkLabel: "View products", empty: "Nothing is at zero.", rows: outRows },
      ],
    };
  }

  const managerApprovals = role === "admin" ? pendingManager.length + pendingAccounts.length : mine.length;
  return {
    stats: [
      { label: "Low stock", value: String(low.length), hint: "Available is under each product threshold", href: "/inventory?filter_by=Status.Low&per_page=25&sort_column=created_time&sort_order=D", tone: low.length ? "warn" : "good" },
      { label: "Out of stock", value: String(out.length), hint: "Available is zero", href: "/inventory?filter_by=Status.Out&per_page=25&sort_column=created_time&sort_order=D", tone: out.length ? "bad" : "good" },
      { label: role === "admin" ? "Pending approvals" : "Waiting on you", value: String(managerApprovals), hint: role === "admin" ? "Manager, then Accounts" : "Pending Manager", href: "/approvals", tone: managerApprovals ? "warn" : "ink" },
      { label: "Open orders", value: String(openOrders.length), hint: `${awaitingVerify.length} receipt${awaitingVerify.length === 1 ? "" : "s"} to verify`, href: "/purchase-orders?filter_by=Status.Open&per_page=25&sort_column=created_time&sort_order=D", tone: "ink" },
    ],
    panels: [
      { title: "Low-stock alerts", href: "/inventory?filter_by=Status.Low&per_page=25&sort_column=created_time&sort_order=D", linkLabel: "Open inventory", empty: "No products are under the threshold.", rows: lowRows },
      { title: role === "admin" ? "Approvals in progress" : "Approvals waiting on you", href: "/approvals", linkLabel: "Open queue", empty: "Nothing is waiting for approval.", rows: approvalRows },
      { title: "Outstanding purchase orders", href: "/purchase-orders", linkLabel: "View orders", empty: "No open or partial orders.", rows: orderRows },
      { title: "Deliveries awaiting verification", href: "/receiving?filter_by=Status.AwaitingVerification&per_page=25&sort_column=created_time&sort_order=D", linkLabel: "Open receiving", empty: "No receipts are waiting to be verified.", rows: verifyRows },
      activityPanel,
    ],
  };
}

function formatAed(value: number) {
  return new Intl.NumberFormat("en-AE", {
    style: "currency",
    currency: "AED",
    maximumFractionDigits: 0,
  }).format(value);
}
