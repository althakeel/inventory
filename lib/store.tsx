"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import type {
  PaymentStatus,
  Quotation,
  ReceiptLine,
  Role,
  SalesChannel,
  SalesOrderStatus,
  State,
  Supplier,
  User,
  WorkflowStep,
} from "@/lib/types";

export type Action =
  | { type: "reset" }
  | { type: "login"; userId?: string; email?: string; password?: string }
  | { type: "logout" }
  | { type: "adjustStock"; productId: string; delta: number; note: string }
  | {
      type: "updateProductConfig";
      productId: string;
      monitored?: boolean;
      threshold?: number;
      reorderQuantity?: number;
    }
  | { type: "setThreshold"; productId: string; threshold: number }
  | { type: "createRequest"; productId: string; quantity: number; comment: string }
  | { type: "comment"; requestId: string; text: string }
  | {
      type: "approve";
      requestId: string;
      approvedQuantity?: number;
      quotationId?: string;
      supplierId?: string;
      note?: string;
    }
  | { type: "reject"; requestId: string; reason: string }
  | { type: "saveSupplier"; supplier: Omit<Supplier, "id" | "createdAt"> & { id?: string } }
  | { type: "saveQuotation"; quotation: Omit<Quotation, "id" | "createdAt"> }
  | {
      type: "createOrder";
      supplierId: string;
      expectedDelivery: string;
      quotationRef?: string;
      currency?: string;
      paymentTerms?: string;
      notes: string;
      lines: { productId: string; requestId: string; quantity: number; unitPrice: number }[];
    }
  | { type: "cancelOrder"; orderId: string }
  | {
      type: "recordDelivery";
      orderId: string;
      deliveryNoteRef: string;
      documentName?: string;
      receivedDate?: string;
      discrepancyReason?: string;
      note?: string;
      lines: ReceiptLine[];
    }
  | { type: "verifyReceipt"; receiptId: string }
  | {
      type: "createSalesOrder";
      externalOrderNumber?: string;
      channel?: SalesChannel;
      customerName: string;
      customerEmail?: string;
      customerPhone?: string;
      shippingAddress?: string;
      paymentStatus?: PaymentStatus;
      notes?: string;
      lines: { productId?: string; sku?: string; quantity: number; unitPrice?: number }[];
    }
  | {
      type: "updateSalesOrderStatus";
      salesOrderId: string;
      status: SalesOrderStatus;
      carrier?: string;
      trackingNumber?: string;
    }
  | {
      type: "createEscalation";
      productId: string;
      requestedQty?: number;
    }
  | {
      type: "escalationAction";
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
    }
  | { type: "saveDesignation"; id?: string; name: string; description?: string }
  | { type: "deleteDesignation"; id: string }
  | { type: "saveWorkflow"; steps: WorkflowStep[] }
  | { type: "retryNotification"; notificationId: string }
  | { type: "saveUser"; user: Omit<User, "id" | "active" | "designationId"> & { id?: string; designationId?: string } }
  | { type: "setUserActive"; userId: string; active: boolean }
  | {
      type: "updateSettings";
      warehouseName: string;
      defaultThreshold: number;
      emailCc?: string[];
      whatsappEnabled?: boolean;
      supplierNotifications?: boolean;
      escalationHours?: number;
    }
  | { type: "applyThreshold" };

export interface ActionResult {
  ok: boolean;
  error?: string;
  data?: Record<string, unknown>;
}

interface StoreValue {
  state: State | null;
  ready: boolean;
  busy: boolean;
  lastError: string | null;
  clearError: () => void;
  refresh: () => Promise<void>;
  dispatch: (action: Action) => Promise<ActionResult>;
}

const StoreContext = createContext<StoreValue | null>(null);

function routeFor(action: Action): { url: string; method: "POST" | "PATCH" | "DELETE"; body?: unknown } {
  switch (action.type) {
    case "reset":
      return { url: "/api/reset", method: "POST" };
    case "login":
      return {
        url: "/api/auth/login",
        method: "POST",
        body: { userId: action.userId, email: action.email, password: action.password },
      };
    case "logout":
      return { url: "/api/auth/logout", method: "POST" };
    case "adjustStock":
      return {
        url: `/api/inventory/${encodeURIComponent(action.productId)}/adjust`,
        method: "POST",
        body: { delta: action.delta, note: action.note },
      };
    case "setThreshold":
      return {
        url: `/api/inventory/${encodeURIComponent(action.productId)}`,
        method: "PATCH",
        body: { threshold: action.threshold },
      };
    case "updateProductConfig":
      return {
        url: `/api/inventory/${encodeURIComponent(action.productId)}`,
        method: "PATCH",
        body: {
          monitored: action.monitored,
          threshold: action.threshold,
          reorderQuantity: action.reorderQuantity,
        },
      };
    case "createRequest":
      return {
        url: "/api/requests",
        method: "POST",
        body: { productId: action.productId, quantity: action.quantity, comment: action.comment },
      };
    case "comment":
      return {
        url: `/api/requests/${encodeURIComponent(action.requestId)}/comment`,
        method: "POST",
        body: { text: action.text },
      };
    case "approve":
      return {
        url: `/api/requests/${encodeURIComponent(action.requestId)}/approve`,
        method: "POST",
        body: {
          approvedQuantity: action.approvedQuantity,
          quotationId: action.quotationId,
          supplierId: action.supplierId,
          note: action.note,
        },
      };
    case "reject":
      return {
        url: `/api/requests/${encodeURIComponent(action.requestId)}/reject`,
        method: "POST",
        body: { reason: action.reason },
      };
    case "saveSupplier":
      return { url: "/api/suppliers", method: "POST", body: action.supplier };
    case "saveQuotation":
      return { url: "/api/quotations", method: "POST", body: action.quotation };
    case "createOrder":
      return {
        url: "/api/orders",
        method: "POST",
        body: {
          supplierId: action.supplierId,
          expectedDelivery: action.expectedDelivery,
          quotationRef: action.quotationRef,
          currency: action.currency,
          paymentTerms: action.paymentTerms,
          notes: action.notes,
          lines: action.lines,
        },
      };
    case "cancelOrder":
      return { url: `/api/orders/${encodeURIComponent(action.orderId)}/cancel`, method: "POST" };
    case "recordDelivery":
      return {
        url: "/api/receipts",
        method: "POST",
        body: {
          orderId: action.orderId,
          deliveryNoteRef: action.deliveryNoteRef,
          documentName: action.documentName,
          receivedDate: action.receivedDate,
          discrepancyReason: action.discrepancyReason,
          note: action.note,
          lines: action.lines,
        },
      };
    case "verifyReceipt":
      return { url: `/api/receipts/${encodeURIComponent(action.receiptId)}/verify`, method: "POST" };
    case "createSalesOrder":
      return {
        url: "/api/sales-orders",
        method: "POST",
        body: {
          externalOrderNumber: action.externalOrderNumber,
          channel: action.channel,
          customerName: action.customerName,
          customerEmail: action.customerEmail,
          customerPhone: action.customerPhone,
          shippingAddress: action.shippingAddress,
          paymentStatus: action.paymentStatus,
          notes: action.notes,
          lines: action.lines,
        },
      };
    case "updateSalesOrderStatus":
      return {
        url: `/api/sales-orders/${encodeURIComponent(action.salesOrderId)}/status`,
        method: "POST",
        body: {
          status: action.status,
          carrier: action.carrier,
          trackingNumber: action.trackingNumber,
        },
      };
    case "createEscalation":
      return {
        url: "/api/escalations",
        method: "POST",
        body: {
          productId: action.productId,
          requestedQty: action.requestedQty,
        },
      };
    case "escalationAction":
      return {
        url: `/api/escalations/${encodeURIComponent(action.escalationId)}/action`,
        method: "POST",
        body: {
          decision: action.decision,
          note: action.note,
          proposedProduct: action.proposedProduct,
          proposedSupplier: action.proposedSupplier,
          proposedCost: action.proposedCost,
          approvedQuantity: action.approvedQuantity,
          quotationRef: action.quotationRef,
          quotationAmount: action.quotationAmount,
          paymentMethod: action.paymentMethod,
          paymentReference: action.paymentReference,
          paymentReceiptName: action.paymentReceiptName,
          paymentReceiptDataUrl: action.paymentReceiptDataUrl,
        },
      };
    case "saveDesignation":
      return {
        url: "/api/admin/designations",
        method: "POST",
        body: { id: action.id, name: action.name, description: action.description },
      };
    case "deleteDesignation":
      return {
        url: "/api/admin/designations",
        method: "DELETE",
        body: { id: action.id },
      };
    case "saveWorkflow":
      return {
        url: "/api/admin/workflow",
        method: "PATCH",
        body: { steps: action.steps },
      };
    case "retryNotification":
      return {
        url: `/api/notifications/${encodeURIComponent(action.notificationId)}/retry`,
        method: "POST",
      };
    case "saveUser":
      return { url: "/api/admin/users", method: "POST", body: action.user };
    case "setUserActive":
      return {
        url: `/api/admin/users/${encodeURIComponent(action.userId)}`,
        method: "PATCH",
        body: { active: action.active },
      };
    case "updateSettings":
      return {
        url: "/api/admin/settings",
        method: "PATCH",
        body: {
          warehouseName: action.warehouseName,
          defaultThreshold: action.defaultThreshold,
          emailCc: action.emailCc,
          whatsappEnabled: action.whatsappEnabled,
          supplierNotifications: action.supplierNotifications,
          escalationHours: action.escalationHours,
        },
      };
    case "applyThreshold":
      return { url: "/api/admin/apply-threshold", method: "POST" };
  }
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<State | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/state", { cache: "no-store" });
      const data = (await response.json().catch(() => ({}))) as { state?: State; error?: string };
      if (!response.ok || !data.state) {
        setLastError(data.error || `Could not load inventory (${response.status}).`);
        return;
      }
      setState(data.state);
      setLastError(null);
    } catch {
      setLastError("Network error while loading inventory.");
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const dispatch = useCallback(async (action: Action): Promise<ActionResult> => {
    const { url, method, body } = routeFor(action);
    setBusy(true);
    setLastError(null);
    try {
      const response = await fetch(url, {
        method,
        headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const data = (await response.json().catch(() => ({}))) as {
        state?: State;
        error?: string;
        [key: string]: unknown;
      };
      if (!response.ok) {
        const message = data.error || "Request failed.";
        setLastError(message);
        return { ok: false, error: message };
      }
      if (data.state) {
        setState(data.state);
      }
      return { ok: true, data };
    } catch {
      const message = "Network error while contacting ERP server.";
      setLastError(message);
      return { ok: false, error: message };
    } finally {
      setBusy(false);
    }
  }, []);

  return (
    <StoreContext.Provider
      value={{
        state,
        ready,
        busy,
        lastError,
        clearError: () => setLastError(null),
        refresh,
        dispatch,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const value = useContext(StoreContext);
  if (!value) throw new Error("useStore must be used within StoreProvider");
  return value;
}

export type { Role };
