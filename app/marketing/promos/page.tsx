import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import PromosClient, { type PromoRecord } from "./promos-client";

export const metadata: Metadata = {
    title: "Gestion des Promos",
};

export const dynamic = "force-dynamic";

export default async function MarketingPromosPage() {
    const supabase = await createClient();

    const { data: promosData, error: promosError } = await supabase
        .from("active_promos")
        .select(
            `
      id,
      created_at,
      promo_name,
      discount_percent,
      initial_stock,
      product_ids,
      hs_codes,
      status,
      start_date,
      end_date,
      active_promo_items (
        id,
        promo_id,
        hs_code,
        promo_price
      )
    `
        )
        .order("created_at", { ascending: false });

    if (promosError) {
        console.error("Erreur chargement active_promos:", promosError.message);
    }

    const today = new Date().toISOString().slice(0, 10);

    const initialPromos: PromoRecord[] = (promosData ?? []).map((row) => {
        const rawStatus = (row.status ?? "active") as PromoRecord["status"];
        // Marquage visuel expiré si end_date dépassée
        const effectiveStatus: PromoRecord["status"] =
            row.end_date && row.end_date < today && rawStatus === "active"
                ? "expired"
                : rawStatus;

        return {
            id: row.id,
            created_at: row.created_at,
            promo_name: row.promo_name,
            discount_percent: row.discount_percent,
            initial_stock: Number(row.initial_stock ?? 0),
            sold_stock: 0, // À alimenter via Odoo POS (product_ids / hs_codes entre start_date et end_date)
            product_ids: row.product_ids ?? [],
            hs_codes: row.hs_codes ?? [],
            status: effectiveStatus,
            start_date: row.start_date,
            end_date: row.end_date,
            items: (row.active_promo_items ?? []).map((it) => ({
                id: it.id,
                promo_id: it.promo_id,
                hs_code: it.hs_code,
                promo_price: Number(it.promo_price ?? 0),
            })),
        };
    });

    return <PromosClient initialPromos={initialPromos} />;
}