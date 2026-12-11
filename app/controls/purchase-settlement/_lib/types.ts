export type SettlementStatus = "draft" | "cleared" | "locked";
export type SettlementExpenseType = "fret" | "transit" | "acheteur" | "bancaire" | "autre";

export interface SettlementBatch {
    id: string;
    title: string;
    periodMonth: number;
    periodYear: number;
    sourceFund: string;
    totalDisbursed: number;
    status: SettlementStatus;
    notes: string | null;
    clearedAt: string | null;
    clearedBy: string | null;
    pos: SettlementPoItem[];
    expenses: SettlementExpenseItem[];
}

export interface SettlementPoItem {
    id: string;
    batchId: string;
    odooPoId: number;
    poName: string;
    supplierName: string;
    invoiceNumber: string | null;
    invoiceAmount: number;
    currency: string;
}

export interface SettlementExpenseItem {
    id: string;
    batchId: string;
    expenseType: SettlementExpenseType;
    description: string;
    amount: number;
    receiptFilePath: string | null;
}

export interface SettlementCalculations {
    totalDisbursed: number;
    totalPos: number;
    totalExpenses: number;
    totalJustified: number;
    difference: number; // Disbursed - Justified
    isZero: boolean;
}

export type PurchaseIntentionStatus = "draft" | "validated" | "confirmed" | "cancelled";

export interface PurchaseIntention {
    id: string;
    createdAt: string;
    supplierId: number;
    supplierName: string | null;
    purchaseOrderId: number | null;
    purchaseOrderName: string | null;
    accountId: number;
    accountCode: string | null;
    accountName: string | null;
    totalExpected: number;
    totalOdoo: number | null;
    invoiceReference: string | null;
    poInvoiceReference: string | null;
    proofPath: string | null;
    proofName: string | null;
    proofMimeType: string | null;
    proofSize: number | null;
    validatedBy: string | null;
    validatedAt: string | null;
    confirmedBy: string | null;
    confirmedAt: string | null;
    status: PurchaseIntentionStatus;
    notes: string | null;
}