import type { State } from "@/lib/types";

/**
 * Initial state for a brand-new database.
 *
 * Only configuration lives here: designations, the approval workflow, the team
 * accounts, and default settings. Every business record (products, orders,
 * suppliers, customers, requests, etc.) comes from real sources — the
 * store1920.com sync, the ERP API sync, or entries made in the app.
 */
export function createSeed(): State {
  return {
    session: null,
    settings: {
      warehouseName: "Main warehouse",
      defaultThreshold: 20,
      emailCc: [],
      whatsappEnabled: true,
      supplierNotifications: false,
      escalationHours: 24,
    },
    designations: [
      { id: "DES-ADMIN", name: "Super Admin", code: "SUPER_ADMIN", description: "Full control over designations, users, and workflow routing.", system: true },
      { id: "DES-CS", name: "Customer Support", code: "CUSTOMER_SUPPORT", description: "First alert on out-of-stock store1920.com orders; resolves with customer or escalates to Operation.", system: true },
      { id: "DES-OPS", name: "Operation", code: "OPERATION", description: "Checks fulfillment issues, routes to Procurement, approves new products, and executes post-payment delivery.", system: true },
      { id: "DES-PROC", name: "Procurement", code: "PROCUREMENT", description: "Sources out-of-stock or replacement products, manages vendors, quotes, and purchase orders.", system: true },
      { id: "DES-MKT", name: "Marketing", code: "MARKETING", description: "Reviews new product listing, pricing, and storefront presentation.", system: true },
      { id: "DES-MKTM", name: "Marketing Management", code: "MARKETING_MGMT", description: "Provides department management signature before GM approval.", system: true },
      { id: "DES-ACC", name: "Accounts", code: "ACCOUNTS", description: "Reviews cost/budget and releases supplier payment after GM signature.", system: true },
      { id: "DES-GM", name: "GM", code: "GM", description: "General Manager final executive signature.", system: true },
      { id: "DES-IT", name: "IT Support", code: "IT_SUPPORT", description: "Maintains store1920.com sync, ERP integrations, and notifications.", system: true },
      { id: "DES-WH", name: "Warehouse / Stock", code: "WAREHOUSE", description: "Receives goods, packs/ships orders, and records physical counts.", system: true },
      { id: "DES-VER", name: "Authorized Verifier", code: "VERIFIER", description: "Independently verifies goods receipts before stock increases.", system: true },
      { id: "DES-MKTP", name: "Marketplaces", code: "MARKETPLACES", description: "Manages marketplace channels and listings.", system: false },
      { id: "DES-MERCH", name: "Merchandising", code: "MERCHANDISING", description: "Manages product catalog and merchandising.", system: false },
    ],
    workflowSteps: [
      {
        id: "WF-1",
        title: "Low / Out-of-Stock Alert",
        designationId: "DES-OPS",
        visibleDesignationIds: ["DES-CS", "DES-OPS"],
        actionLabel: "Send to Procurement",
        canResolve: true,
        description: "Shown to Customer Support and Operation whenever stock is low or out of stock. Operation forwards to Procurement to check supplier availability.",
      },
      {
        id: "WF-2",
        title: "Procurement Supplier Availability",
        designationId: "DES-PROC",
        actionLabel: "Confirm Availability & Return to Operation",
        requiresProductDetails: true,
        description: "Procurement checks with suppliers if the product is available and sends supplier availability details back to Operation.",
      },
      {
        id: "WF-3",
        title: "Operation Approval & Quantity",
        designationId: "DES-OPS",
        actionLabel: "Approve & Send Quantity to Marketing Manager",
        requiresQuantity: true,
        description: "Operation reviews supplier availability, approves the item, and sends it to the Marketing Manager with the required quantity.",
      },
      {
        id: "WF-4",
        title: "Marketing Manager Quantity Approval",
        designationId: "DES-MKTM",
        actionLabel: "Approve Quantity & Send to Procurement",
        description: "Marketing Manager approves the quantity and sends it back to Procurement to collect the quotation from suppliers.",
      },
      {
        id: "WF-5",
        title: "Procurement Supplier Quotation",
        designationId: "DES-PROC",
        actionLabel: "Submit Quotation to Marketing Manager",
        requiresQuotation: true,
        description: "Procurement collects the quotation from suppliers and submits the quotation details to the Marketing Manager.",
      },
      {
        id: "WF-6",
        title: "Marketing Manager Quotation Approval",
        designationId: "DES-MKTM",
        actionLabel: "Approve Quotation & Send to Accounts",
        description: "Marketing Manager reviews and approves the supplier quotation and forwards it to Accounts for payment.",
      },
      {
        id: "WF-7",
        title: "Accounts Payment & Receipt Upload",
        designationId: "DES-ACC",
        actionLabel: "Submit Payment & Upload Receipt",
        requiresPaymentRef: true,
        notifyOnCompleteDesignationIds: ["DES-PROC", "DES-OPS", "DES-MKTM"],
        description: "Accounts completes payment (Bank Transfer or other method) and uploads the transfer receipt. Once accepted, confirmation and receipt are sent to Procurement, Operation, and Marketing Manager.",
      },
      {
        id: "WF-8",
        title: "Procurement Execution",
        designationId: "DES-PROC",
        visibleDesignationIds: ["DES-PROC", "DES-OPS", "DES-MKTM"],
        actionLabel: "Confirm Procurement & Close Case",
        canResolve: true,
        description: "Procurement, Operation, and Marketing Manager have received the payment confirmation and transfer receipt to complete procurement.",
      },
    ],
    escalations: [],
    users: [
      { id: "USR-5", name: "Rohith", email: "lthakeel.com@gmail.com", password: "7433", role: "admin", designationId: "DES-ADMIN", active: true },
      { id: "USR-3", name: "Mudasir", email: "accounts@althakeel.com", password: "7433", role: "accounts", designationId: "DES-ACC", active: true },
      { id: "USR-10", name: "Abdulla", email: "marketing@althakeel.com", password: "7433", role: "manager", designationId: "DES-MKTM", active: true },
      { id: "USR-9", name: "Bilal", email: "marketplaces@althakeel.com", password: "7433", role: "manager", designationId: "DES-MKTP", active: true },
      { id: "USR-11", name: "Mariam", email: "marketing@althakeel.com", password: "7433", role: "manager", designationId: "DES-GM", active: true },
      { id: "USR-12", name: "Amritha", email: "development1@althakeel.com", password: "7433", role: "admin", designationId: "DES-IT", active: true },
      { id: "USR-13", name: "Aslam", email: "development4@althakeel.com", password: "7433", role: "admin", designationId: "DES-IT", active: true },
      { id: "USR-14", name: "Gayathri", email: "merchandising@althakeel.com", password: "7433", role: "manager", designationId: "DES-MERCH", active: true },
      { id: "USR-8", name: "Rashid CN", email: "operations@althakeel.com", password: "7433", role: "manager", designationId: "DES-OPS", active: true },
      { id: "USR-7", name: "Rocky", email: "support@althakeel.com", password: "7433", role: "warehouse", designationId: "DES-CS", active: true },
      { id: "USR-4", name: "Prabal", email: "pocurement@althakeel.com", password: "7433", role: "procurement", designationId: "DES-PROC", active: true },
    ],
    suppliers: [],
    quotations: [],
    products: [],
    movements: [],
    salesOrders: [],
    requests: [],
    orders: [],
    receipts: [],
    notifications: [],
    activity: [],
  };
}
