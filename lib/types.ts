export type Role =
  | "warehouse"
  | "verifier"
  | "manager"
  | "accounts"
  | "procurement"
  | "admin";

export type RequestStatus =
  | "pending_procurement"
  | "pending_manager"
  | "pending_accounts"
  | "approved"
  | "rejected";

export type OrderStatus = "open" | "partial" | "completed" | "cancelled";

export type ReceiptStatus = "awaiting_verification" | "verified";

export type SalesOrderStatus =
  | "confirmed"
  | "out_of_stock_hold"
  | "packed"
  | "shipped"
  | "delivered"
  | "cancelled";

export type SalesChannel = "store1920.com" | "mobile_app" | "manual";

export type PaymentStatus = "paid" | "cod" | "pending";

export type Tone = "good" | "warn" | "bad" | "info" | "neutral";

export type NotificationChannel = "email" | "whatsapp";

export type NotificationTrigger =
  | "new_request"
  | "manager_approved"
  | "accounts_approved"
  | "po_issued"
  | "rejected"
  | "discrepancy"
  | "receipt_verified";

export interface Designation {
  id: string;
  name: string;
  code: string;
  description: string;
  system?: boolean;
}

export interface WorkflowStep {
  id: string;
  title: string;
  designationId: string;
  visibleDesignationIds?: string[];
  actionLabel: string;
  canResolve?: boolean;
  requiresProductDetails?: boolean;
  requiresQuantity?: boolean;
  requiresQuotation?: boolean;
  requiresPaymentRef?: boolean;
  notifyOnCompleteDesignationIds?: string[];
  description: string;
}

export interface EscalationEvent {
  id: string;
  at: string;
  actor: string;
  designationName: string;
  action: string;
  note?: string;
}

export interface EscalationCase {
  id: string;
  salesOrderId: string;
  externalOrderNumber: string;
  customerName: string;
  productId: string;
  productName: string;
  sku: string;
  requestedQty: number;
  availableAtOrder: number;
  status: "open" | "resolved";
  currentStepIndex: number;
  currentStepId: string;
  currentDesignationId: string;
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
  resolutionNote?: string;
  createdAt: string;
  updatedAt: string;
  history: EscalationEvent[];
}

export interface User {
  id: string;
  name: string;
  email: string;
  password?: string;
  role: Role;
  designationId: string;
  active: boolean;
}

export interface Supplier {
  id: string;
  name: string;
  contact: string;
  email: string;
  phone: string;
  address: string;
  leadDays: number;
  defaultPaymentTerms: string;
  currency: string;
  createdAt: string;
}

export interface Quotation {
  id: string;
  reference: string;
  supplierId: string;
  productId: string;
  unitPrice: number;
  currency: string;
  paymentTerms: string;
  validUntil: string;
  createdAt: string;
}

export interface Product {
  id: string;
  name: string;
  sku: string;
  category: string;
  available: number;
  reserved: number;
  incoming: number;
  threshold: number;
  reorderQuantity: number;
  monitored: boolean;
  location: string;
  supplierId: string;
  unit: string;
  imageUrl?: string;
  createdAt: string;
}

export interface Movement {
  id: string;
  productId: string;
  at: string;
  kind: "adjustment" | "receipt" | "sale";
  quantity: number;
  note: string;
  actor: string;
  receiptId?: string;
  salesOrderId?: string;
}

export interface SalesOrderLine {
  productId: string;
  quantity: number;
  unitPrice: number;
}

export interface SalesOrder {
  id: string;
  externalOrderNumber: string;
  channel: SalesChannel;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: string;
  paymentStatus: PaymentStatus;
  status: SalesOrderStatus;
  trackingNumber?: string;
  carrier?: string;
  createdAt: string;
  updatedAt: string;
  notes: string;
  lines: SalesOrderLine[];
}

export interface HistoryEvent {
  id: string;
  at: string;
  actor: string;
  action: string;
  detail?: string;
}

export interface Comment {
  id: string;
  at: string;
  author: string;
  text: string;
}

export interface PurchaseRequest {
  id: string;
  productId: string;
  location: string;
  quantity: number;
  approvedQuantity?: number;
  status: RequestStatus;
  source: "automatic" | "manual";
  createdAt: string;
  createdBy: string;
  quotationId?: string;
  supplierId?: string;
  supplierResponse?: string;
  comments: Comment[];
  history: HistoryEvent[];
  rejectionReason?: string;
  orderId?: string;
}

export interface OrderLine {
  productId: string;
  requestId?: string;
  quantity: number;
  unitPrice: number;
  received: number;
  accepted: number;
  damaged: number;
}

export interface PurchaseOrder {
  id: string;
  supplierId: string;
  quotationRef?: string;
  currency: string;
  paymentTerms: string;
  status: OrderStatus;
  expectedDelivery: string;
  createdAt: string;
  createdBy: string;
  notes: string;
  lines: OrderLine[];
}

export interface ReceiptLine {
  productId: string;
  delivered: number;
  accepted: number;
  damaged: number;
}

export interface Receipt {
  id: string;
  orderId: string;
  status: ReceiptStatus;
  recordedAt: string;
  recordedBy: string;
  recordedById: string;
  verifiedAt?: string;
  verifiedBy?: string;
  verifiedById?: string;
  deliveryNoteRef: string;
  documentName: string;
  receivedDate: string;
  discrepancyReason?: string;
  overdeliveryFlag?: boolean;
  note: string;
  lines: ReceiptLine[];
}

export interface NotificationRecord {
  id: string;
  at: string;
  trigger: NotificationTrigger;
  channel: NotificationChannel;
  recipients: string[];
  cc: string[];
  subject: string;
  body: string;
  href: string;
  status: "sent" | "failed";
  error?: string;
}

export interface Activity {
  id: string;
  at: string;
  actor: string;
  text: string;
  href: string;
}

export interface Settings {
  warehouseName: string;
  defaultThreshold: number;
  emailCc: string[];
  whatsappEnabled: boolean;
  supplierNotifications: boolean;
  escalationHours: number;
  /** ISO time of the last successful store1920 ERP sync (used for incremental pulls). */
  erpLastSyncAt?: string;
}

export interface Session {
  userId: string;
}

export interface State {
  session: Session | null;
  users: User[];
  designations: Designation[];
  workflowSteps: WorkflowStep[];
  escalations: EscalationCase[];
  suppliers: Supplier[];
  quotations: Quotation[];
  products: Product[];
  movements: Movement[];
  salesOrders: SalesOrder[];
  requests: PurchaseRequest[];
  orders: PurchaseOrder[];
  receipts: Receipt[];
  notifications: NotificationRecord[];
  activity: Activity[];
  settings: Settings;
}
