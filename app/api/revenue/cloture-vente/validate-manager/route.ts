import { NextRequest, NextResponse } from "next/server";
import { createClient, getServerAuth } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// Remplace par ton API Gateway WhatsApp / Twilio / Evolution API / Meta Cloud
async function sendWhatsAppNotification(phoneNumber: string, message: string) {
    const whatsappApiUrl = process.env.WHATSAPP_API_URL;
    const whatsappToken = process.env.WHATSAPP_API_TOKEN;

    if (!whatsappApiUrl || !whatsappToken) {
        console.warn("[WHATSAPP] Clés API non configurées, notification simulée.");
        return { success: true, simulated: true };
    }

    try {
        const res = await fetch(whatsappApiUrl, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${whatsappToken}`,
            },
            body: JSON.stringify({
                phone: phoneNumber,
                message: message,
            }),
        });
        return await res.json();
    } catch (err) {
        console.error("[WHATSAPP_ERROR]", err);
        return { success: false, error: err };
    }
}

export async function POST(req: NextRequest) {
    try {
        const auth = await getServerAuth();
        if (!auth.user || !["admin", "manager", "financier"].includes(auth.profile?.role ?? "")) {
            return NextResponse.json({ error: "Non autorisé" }, { status: 403 });
        }

        const body = await req.json();
        const { shopId, date, closurePhotoUrl, notes, noCodeJustifications } = body;

        if (!shopId || !date) {
            return NextResponse.json({ error: "Paramètres de clôture manquants" }, { status: 400 });
        }

        if (!closurePhotoUrl) {
            return NextResponse.json({ error: "La photo physique de la clôture est obligatoire." }, { status: 400 });
        }

        const supabase = await createClient();

        // 1. Enregistrer ou mettre à jour la clôture dans cash_closures
        const { data: closure, error: closureErr } = await (supabase as any)
            .from("cash_closures")
            .upsert(
                {
                    shop_id: Number(shopId),
                    opening_date: date,
                    closing_date: date,
                    closure_status: "manager_validated",
                    manager_id: auth.user.id,
                    manager_validated_at: new Date().toISOString(),
                    notes: notes || null,
                    // On peut stocker l'URL de la photo dans notes ou dans un champ dédié si présent
                },
                { onConflict: "shop_id, opening_date" },
            )
            .select()
            .single();

        if (closureErr) throw closureErr;

        // 2. Enregistrer les justifications des ventes sans code si fournies
        if (Array.isArray(noCodeJustifications) && noCodeJustifications.length > 0) {
            const rows = noCodeJustifications.map((j: any) => ({
                cash_closure_id: closure.id,
                sale_id: j.saleId,
                sale_reference: j.saleRef || "SANS_CODE",
                sale_amount: j.amount || 0,
                justification_text: j.text,
                manager_id: auth.user?.id,
                manager_name: auth.profile?.full_name || auth.user?.email,
            }));

            await (supabase as any).from("negative_sale_justifications").upsert(rows, {
                onConflict: "cash_closure_id, sale_id",
            });
        }

        // 3. Envoyer la notification WhatsApp au numéro de contrôle
        const controlPhoneNumber = process.env.WHATSAPP_CONTROL_NUMBER || "+243000000000";
        const messageTemplate =
            `🚨 *NOUVELLE CLÔTURE VALIDÉE (MANAGER)*\n\n` +
            `📅 Date : ${date}\n` +
            `🏬 Boutique ID : ${shopId}\n` +
            `👤 Validé par : ${auth.profile?.full_name || auth.user.email}\n` +
            `📸 Photo Clôture : ${closurePhotoUrl}\n` +
            `⚠️ Ventes sans code justifiées : ${noCodeJustifications?.length || 0}\n\n` +
            `Merci de procéder au contrôle financier.`;

        await sendWhatsAppNotification(controlPhoneNumber, messageTemplate);

        return NextResponse.json({ success: true, closureId: closure.id });
    } catch (err: any) {
        console.error("[VALIDATE_MANAGER_API] error:", err);
        return NextResponse.json({ error: err.message || "Erreur serveur" }, { status: 500 });
    }
}