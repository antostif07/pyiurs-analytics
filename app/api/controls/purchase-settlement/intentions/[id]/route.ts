import { NextRequest, NextResponse } from "next/server";
import { createClient, getServerAuth } from "@/lib/supabase/server";

const ALLOWED_ROLES = ["admin", "controller", "financier"];

type Action = "validate" | "confirm" | "cancel";

export async function PATCH(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> },
) {
    const auth = await getServerAuth();
    if (!auth.user || !ALLOWED_ROLES.includes(auth.profile?.role ?? "")) {
        return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }

    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const action = body.action as Action | undefined;
    const invoiceReference = (body.invoiceReference as string | undefined)?.trim();
    const notes = (body.notes as string | undefined)?.trim();

    if (!action || !["validate", "confirm", "cancel"].includes(action)) {
        return NextResponse.json({ error: "Action invalide" }, { status: 400 });
    }

    const supabase = await createClient();

    const { data: current, error: fetchErr } = await (supabase as any)
        .from("purchase_intentions")
        .select("*")
        .eq("id", id)
        .single();

    if (fetchErr || !current) {
        return NextResponse.json({ error: "Intention introuvable" }, { status: 404 });
    }

    const finalInvoiceRef = invoiceReference || current.invoice_reference;

    if ((action === "validate" || action === "confirm") && !finalInvoiceRef) {
        return NextResponse.json(
            { error: "La référence facture est obligatoire pour valider ou confirmer." },
            { status: 400 },
        );
    }

    const updates: Record<string, unknown> = {};

    if (action === "validate") {
        if (current.status !== "draft") {
            return NextResponse.json(
                { error: "Seules les intentions en brouillon peuvent être validées." },
                { status: 400 },
            );
        }
        updates.status = "validated";
        updates.invoice_reference = finalInvoiceRef;
        updates.validated_by = auth.user.id;
        updates.validated_at = new Date().toISOString();
    } else if (action === "confirm") {
        if (current.status !== "validated") {
            return NextResponse.json(
                { error: "L'intention doit être validée avant d'être confirmée." },
                { status: 400 },
            );
        }
        updates.status = "confirmed";
        updates.invoice_reference = finalInvoiceRef;
        updates.confirmed_by = auth.user.id;
        updates.confirmed_at = new Date().toISOString();
    } else {
        updates.status = "cancelled";
    }

    if (notes) updates.notes = notes;

    const { data, error } = await (supabase as any)
        .from("purchase_intentions")
        .update(updates)
        .eq("id", id)
        .select()
        .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ success: true, intention: data });
}