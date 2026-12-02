import { NextRequest, NextResponse } from "next/server";
import { createClient, getServerAuth } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
    const auth = await getServerAuth();
    if (!auth.user || !["admin", "controller"].includes(auth.profile?.role ?? "")) {
        return NextResponse.json({ error: "Non autorisé" }, { status: 403 });
    }

    const body = await req.json();
    const { action, batchId, payload } = body;
    const supabase = await createClient();

    try {
        // 1. Créer un nouveau lot de décaissement
        if (action === "create_batch") {
            const { data, error } = await (supabase as any)
                .from("purchase_settlement_batches")
                .insert({
                    title: payload.title,
                    period_month: payload.month,
                    period_year: payload.year,
                    source_fund: payload.sourceFund,
                    total_disbursed: payload.totalDisbursed,
                })
                .select()
                .single();
            if (error) throw error;
            return NextResponse.json({ batch: data });
        }

        // 2. Mettre à jour le montant décaissé
        if (action === "update_disbursed") {
            const { error } = await (supabase as any)
                .from("purchase_settlement_batches")
                .update({ total_disbursed: payload.totalDisbursed, updated_at: new Date().toISOString() })
                .eq("id", batchId);
            if (error) throw error;
            return NextResponse.json({ success: true });
        }

        // 3. Rattacher un PO Odoo
        if (action === "add_po") {
            const { data, error } = await (supabase as any)
                .from("purchase_settlement_pos")
                .insert({
                    batch_id: batchId,
                    odoo_po_id: payload.odooPoId,
                    po_name: payload.poName,
                    supplier_name: payload.supplierName,
                    invoice_number: payload.invoiceNumber,
                    invoice_amount: payload.invoiceAmount,
                    currency: payload.currency || "USD",
                })
                .select()
                .single();
            if (error) throw error;
            return NextResponse.json({ po: data });
        }

        // 4. Supprimer un PO rattaché
        if (action === "delete_po") {
            await (supabase as any)
                .from("purchase_settlement_pos")
                .delete()
                .eq("id", payload.id);
            return NextResponse.json({ success: true });
        }

        // 5. Ajouter un frais annexe (fret, transit, etc.)
        if (action === "add_expense") {
            const { data, error } = await (supabase as any)
                .from("purchase_settlement_expenses")
                .insert({
                    batch_id: batchId,
                    expense_type: payload.expenseType,
                    description: payload.description,
                    amount: payload.amount,
                })
                .select()
                .single();
            if (error) throw error;
            return NextResponse.json({ expense: data });
        }

        // 6. Supprimer un frais
        if (action === "delete_expense") {
            await (supabase as any)
                .from("purchase_settlement_expenses")
                .delete()
                .eq("id", payload.id);
            return NextResponse.json({ success: true });
        }

        // 7. APUREMENT FINAL À 0.00 $ (Validation ferme)
        if (action === "lock_cleared") {
            const { error } = await (supabase as any)
                .from("purchase_settlement_batches")
                .update({
                    status: "cleared",
                    cleared_at: new Date().toISOString(),
                    cleared_by: auth.user.id,
                    updated_at: new Date().toISOString(),
                })
                .eq("id", batchId);
            if (error) throw error;
            return NextResponse.json({ success: true });
        }

        return NextResponse.json({ error: "Action inconnue" }, { status: 400 });
    } catch (e: any) {
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}