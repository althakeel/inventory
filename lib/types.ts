export type Role =
  | "warehouse"
  | "manager"
  | "accounts"
  | "procurement"
  | "admin";

export type RequestStatus =
  | "pending_manager"
  | "pending_accounts"
  | "approved"
  | "rejected";

export type OrderStatus = "open" | "partial" | "completed" | "cancelled";

export type ReceiptStatus = "awaiting_verification" | "verified";

export type Tone = "good" | "warn" | "bad" | "info" | "neutral";

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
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
  location: string;
  supplierId: string;
  unit: string;
  createdAt: string;
}

export interface Movement {
  id: string;
  productId: string;
  at: string;
  kind: "adjustment" | "receipt";
  quantity: number;
  note: string;
  actor: string;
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
  quantity: number;
  status: RequestStatus;
  source: "automatic" | "manual";
  createdAt: string;
  createdBy: string;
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
  verifiedAt?: string;
  verifiedBy?: string;
  documentName: string;
  note: string;
  lines: ReceiptLine[];
}

export interface Activity {
  id: string;
  at: string;
  text: string;
  href: string;
}

export interface Settings {
  warehouseName: string;
  defaultThreshold: number;
}

export interface Session {
  userId: string;
}

export interface State {
  session: Session | null;
  users: User[];
  suppliers: Supplier[];
  products: Product[];
  movements: Movement[];
  requests: PurchaseRequest[];
  orders: PurchaseOrder[];
  receipts: Receipt[];
  activity: Activity[];
  settings: Settings;
}
