import { createClient, getServerAuth } from "@/lib/supabase/server";
import { odooClient } from "@/lib/odoo/odoo-json2-client";
import type {
    SettlementBatch,
    SettlementCalculations,
    SettlementExpenseType,
} from "../types";

export async function fetchSettlementBatches(year?: number): Promise<SettlementBatch[]> {
    const supabase = await createClient();
    const currentYear = year || new Date().getFullYear();

    const { data: batches, error } = await (supabase as any)
        .from("purchase_settlement_batches")
        .select(`
            id, title, period_month, period_year, source_fund, total_disbursed, status, notes, cleared_at,
            purchase_settlement_pos (*),
            purchase_settlement_expenses (*)
        `)
        .eq("period_year", currentYear)
        .order("period_month", { ascending: false });

    if (error) {
        console.error("[SETTLEMENT_SERVICE] Error:", error.message);
        return [];
    }

    return (batches ?? []).map((b: any) => ({
        id: b.id,
        title: b.title,
        periodMonth: b.period_month,
        periodYear: b.period_year,
        sourceFund: b.source_fund,
        totalDisbursed: Number(b.total_disbursed ?? 0),
        status: b.status,
        notes: b.notes,
        clearedAt: b.cleared_at,
        clearedBy: b.cleared_by,
        pos: (b.purchase_settlement_pos ?? []).map((p: any) => ({
            id: p.id,
            batchId: p.batch_id,
            odooPoId: p.odoo_po_id,
            poName: p.po_name,
            supplierName: p.supplier_name,
            invoiceNumber: p.invoice_number,
            invoiceAmount: Number(p.invoice_amount ?? 0),
            currency: p.currency,
        })),
        expenses: (b.purchase_settlement_expenses ?? []).map((e: any) => ({
            id: e.id,
            batchId: e.batch_id,
            expenseType: e.expense_type,
            description: e.description,
            amount: Number(e.amount ?? 0),
            receiptFilePath: e.receipt_file_path,
        })),
    }));
}

// Recherche instantanée des POs Odoo à rattacher
export async function searchOdooPurchaseOrders(query: string) {
    const clean = query.trim();
    if (!clean) return [];

    return await odooClient.searchRead<{
        id: number;
        name: string;
        partner_id: [number, string] | false;
        amount_total: number;
    }>("purchase.order", {
        domain: [
            ["state", "in", ["purchase", "done"]],
            "|",
            ["name", "ilike", clean],
            ["partner_id.name", "ilike", clean],
        ],
        fields: ["name", "partner_id", "amount_total"],
        limit: 15,
        order: "id desc",
    });
}