import { createClient } from "@/lib/supabase/server";
import type { PurchaseIntention } from "../types";

/** Date de mise en service : seules les écritures à partir de cette date sont affichées. */
export const INTENTIONS_LIVE_FROM = "2026-12-11T00:00:00.000Z";

export async function fetchPurchaseIntentions(): Promise<PurchaseIntention[]> {
    const supabase = await createClient();

    const { data, error } = await (supabase as any)
        .from("purchase_intentions")
        .select("*")
        .gte("created_at", INTENTIONS_LIVE_FROM)
        .order("created_at", { ascending: false });

    if (error) {
        console.error("[INTENTIONS] fetch error:", error.message);
        return [];
    }

    return (data ?? []).map(mapRow);
}

function mapRow(r: any): PurchaseIntention {
    return {
        id: r.id,
        createdAt: r.created_at,
        supplierId: r.supplier_id,
        supplierName: r.supplier_name,
        purchaseOrderId: r.purchase_order_id,
        purchaseOrderName: r.purchase_order_name,
        accountId: r.account_id,
        accountCode: r.account_code,
        accountName: r.account_name,
        totalExpected: Number(r.total_expected ?? 0),
        totalOdoo: r.total_odoo != null ? Number(r.total_odoo) : null,
        invoiceReference: r.invoice_reference,
        poInvoiceReference: r.po_invoice_reference,
        proofPath: r.proof_path,
        proofName: r.proof_name,
        proofMimeType: r.proof_mime_type,
        proofSize: r.proof_size,
        validatedBy: r.validated_by,
        validatedAt: r.validated_at,
        confirmedBy: r.confirmed_by,
        confirmedAt: r.confirmed_at,
        status: r.status,
        notes: r.notes,
    };
}