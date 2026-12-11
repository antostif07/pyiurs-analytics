import { NextRequest, NextResponse } from "next/server";
import { createClient, getServerAuth } from "@/lib/supabase/server";

const ALLOWED_ROLES = ["admin", "controller", "financier"];
const BUCKET = "purchase-intentions-proofs";

export async function POST(req: NextRequest) {
    const auth = await getServerAuth();
    if (!auth.user || !ALLOWED_ROLES.includes(auth.profile?.role ?? "")) {
        return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }

    const supabase = await createClient();
    const form = await req.formData();

    const supplierId = Number(form.get("supplierId"));
    const accountId = Number(form.get("accountId"));
    if (!supplierId || !accountId) {
        return NextResponse.json(
            { error: "supplierId et accountId sont obligatoires" },
            { status: 400 },
        );
    }

    let proofPath: string | null = null;
    let proofName: string | null = null;
    let proofMimeType: string | null = null;
    let proofSize: number | null = null;

    const proof = form.get("proof");
    if (proof instanceof File && proof.size > 0) {
        const ext = proof.name.split(".").pop()?.toLowerCase() ?? "bin";
        const path = `${auth.user.id}/${crypto.randomUUID()}.${ext}`;

        const { error: upErr } = await supabase.storage
            .from(BUCKET)
            .upload(path, proof, { contentType: proof.type, upsert: false });

        if (upErr) {
            return NextResponse.json(
                { error: `Échec upload preuve: ${upErr.message}` },
                { status: 500 },
            );
        }

        proofPath = path;
        proofName = proof.name;
        proofMimeType = proof.type;
        proofSize = proof.size;
    }

    const purchaseOrderIdRaw = form.get("purchaseOrderId");
    const totalOdooRaw = form.get("totalOdoo");

    const { data, error } = await (supabase as any)
        .from("purchase_intentions")
        .insert({
            supplier_id: supplierId,
            supplier_name: (form.get("supplierName") as string) || null,
            purchase_order_id: purchaseOrderIdRaw ? Number(purchaseOrderIdRaw) : null,
            purchase_order_name: (form.get("purchaseOrderName") as string) || null,
            account_id: accountId,
            account_code: (form.get("accountCode") as string) || null,
            account_name: (form.get("accountName") as string) || null,
            total_expected: Number(form.get("totalExpected") ?? 0),
            total_odoo: totalOdooRaw ? Number(totalOdooRaw) : null,
            invoice_reference: (form.get("invoiceReference") as string) || null,
            po_invoice_reference: (form.get("poInvoiceReference") as string) || null,
            proof_path: proofPath,
            proof_name: proofName,
            proof_mime_type: proofMimeType,
            proof_size: proofSize,
            proof_uploaded_by: proofPath ? auth.user.id : null,
            proof_uploaded_at: proofPath ? new Date().toISOString() : null,
            notes: (form.get("notes") as string) || null,
            status: "draft",
        })
        .select()
        .single();

    if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, intention: data });
}

/** Génère une URL signée (1 h) pour consulter une preuve. */
export async function GET(req: NextRequest) {
    const auth = await getServerAuth();
    if (!auth.user) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });

    const path = new URL(req.url).searchParams.get("path");
    if (!path) return NextResponse.json({ error: "path requis" }, { status: 400 });

    const supabase = await createClient();
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 3600);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.redirect(data.signedUrl);
}