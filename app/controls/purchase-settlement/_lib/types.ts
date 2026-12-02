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