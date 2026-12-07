import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { createClient, getServerAuth } from "@/lib/supabase/server";
import {
    getExportProductsByHsCodes,
    slugifyPromoName,
} from "@/app/marketing/promos/_lib/promo-odoo";

export async function GET(
    request: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    const auth = await getServerAuth();
    if (
        !auth.user ||
        !auth.profile ||
        (auth.profile.role !== "admin" && auth.profile.role !== "manager")
    ) {
        return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }

    try {
        const { id } = await context.params;
        const { searchParams } = new URL(request.url);
        const onlyAvailable = searchParams.get("onlyAvailable") === "1";

        const supabase = await createClient();

        const { data: promo, error: promoErr } = await supabase
            .from("active_promos")
            .select("id, promo_name")
            .eq("id", id)
            .single();

        if (promoErr || !promo) {
            return NextResponse.json(
                { error: "Promotion introuvable" },
                { status: 404 }
            );
        }

        const { data: items, error: itemsErr } = await supabase
            .from("active_promo_items")
            .select("hs_code, promo_price, ceo_validated_price")
            .eq("promo_id", id)
            .order("hs_code", { ascending: true });

        if (itemsErr) {
            return NextResponse.json({ error: itemsErr.message }, { status: 500 });
        }

        const products = await getExportProductsByHsCodes(
            (items ?? []).map((i) => ({
                hs_code: i.hs_code,
                promo_price: Number(i.promo_price ?? 0),
                ceo_validated_price:
                    i.ceo_validated_price !== null &&
                        i.ceo_validated_price !== undefined
                        ? Number(i.ceo_validated_price)
                        : null,
            })),
            promo.promo_name,
            { onlyAvailable }
        );

        const sheetRows = products.map((p) => ({
            id_externe: p.id_externe,
            barcode: p.barcode,
            nom: p.name,
            cout: p.cost,
            ancien_prix: p.ancien_prix,
            prix_promo: p.prix_promo,
            tags: p.tags,
            ...(onlyAvailable ? { stock: p.stock ?? 0 } : {}),
            hs_code: p.hs_code,
            id_externe_template: p.id_externe_template,
        }));

        const headers = onlyAvailable
            ? [
                "id_externe",
                "barcode",
                "nom",
                "cout",
                "ancien_prix",
                "prix_promo",
                "tags",
                "stock",
                "hs_code",
                "id_externe_template",
            ]
            : [
                "id_externe",
                "barcode",
                "nom",
                "cout",
                "ancien_prix",
                "prix_promo",
                "tags",
                "hs_code",
                "id_externe_template",
            ];

        const worksheet = XLSX.utils.json_to_sheet(sheetRows, { header: headers });
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, "Produits Promo");

        const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
        const promoSlug = slugifyPromoName(promo.promo_name) || "promo";
        const suffix = onlyAvailable ? "_disponibles" : "";

        return new NextResponse(buffer, {
            status: 200,
            headers: {
                "Content-Type":
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                "Content-Disposition": `attachment; filename="promo_${promoSlug}${suffix}.xlsx"`,
            },
        });
    } catch (err) {
        console.error("Erreur export Excel promo:", err);
        return NextResponse.json(
            { error: err instanceof Error ? err.message : "Erreur export Excel" },
            { status: 500 }
        );
    }
}