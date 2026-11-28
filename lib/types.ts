export type LanguageCode =
  | "hi"
  | "mr"
  | "gu"
  | "kn"
  | "te"
  | "ta"
  | "en";

export type PaymentStatus = "paid" | "pending" | "partial";

export type TransactionType = "sale" | "payment" | "restock";

export interface VendorDoc {
  username: string;
  name: string;
  businessName: string;
  marketLocation: string;
  language: LanguageCode;
  commodities: string[];
  createdAt: Date;
  updatedAt: Date;
}

export interface InventoryDoc {
  username: string;
  /** Canonical commodity key, e.g. apple */
  commodity: string;
  unit: string;
  quantity: number;
  createdAt: Date;
  updatedAt: Date;
}

export type InventoryItem = InventoryDoc & { _id?: string };

export interface BuyerDoc {
  username: string;
  name: string;
  outstandingBalance: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface TransactionItem {
  commodity: string;
  quantity: number;
  unit: string;
  unitPrice: number | null;
  lineTotal: number | null;
  pricePending?: boolean;
}

export interface TransactionDoc {
  username: string;
  type: TransactionType;
  buyerName: string;
  buyerId?: string;
  items: TransactionItem[];
  totalAmount: number;
  amountPaid?: number;
  paymentStatus: PaymentStatus;
  rawTranscript: string;
  confirmationText?: string;
  createdAt: Date;
}

/** Client-facing shapes (serialized) */
export type Vendor = VendorDoc & { _id?: string };
export type Buyer = BuyerDoc & { _id?: string };
export type Transaction = TransactionDoc & { _id?: string };

export interface ParsedSale {
  intent: "sale" | "payment" | "restock" | "unknown";
  buyerName: string | null;
  items: TransactionItem[];
  totalAmount: number | null;
  paymentStatus: PaymentStatus;
  amountPaid?: number | null;
  missingFields: string[];
  confirmationText: string;
  confidence: "high" | "medium" | "low";
}

/** One spoken utterance may contain many sales/payments across buyers */
export interface ParsedBatch {
  entries: ParsedSale[];
  confirmationText: string;
  confidence: "high" | "medium" | "low";
}

export interface DashboardSummary {
  username: string;
  date: string;
  totalSales: number;
  totalCollected: number;
  totalPending: number;
  transactionCount: number;
  commodityBreakdown: { commodity: string; quantity: number; amount: number }[];
  buyerOutstanding: { buyerName: string; outstanding: number }[];
  recentTransactions: Transaction[];
}

export type AskQueryType =
  | "today_summary"
  | "commodity_sold"
  | "commodity_by_buyer"
  | "pending_payments"
  | "buyer_outstanding"
  | "inventory_status"
  | "unknown";

export type AnswerWidget =
  | {
      type: "stats";
      items: { label: string; value: number; format?: "inr" | "number"; unit?: string }[];
    }
  | {
      type: "bars";
      title?: string;
      items: { label: string; value: number; format?: "inr" | "number"; unit?: string }[];
    }
  | {
      type: "donut";
      title?: string;
      items: { label: string; value: number; color?: string }[];
    }
  | {
      type: "table";
      title?: string;
      columns: string[];
      rows: string[][];
    }
  | {
      type: "list";
      title?: string;
      items: { title: string; subtitle?: string; value?: string }[];
    }
  | { type: "note"; text: string };

export interface AskAnswer {
  queryType: AskQueryType;
  title: string;
  spokenText: string;
  widgets: AnswerWidget[];
}
