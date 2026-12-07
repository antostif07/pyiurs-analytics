import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import PromoDetailClient from "./promo-detail-client";
import type { PromoStatus } from "../actions";

export const metadata: Metadata = {
    title: "Détail Promotion",
};

export const dynamic = "force-dynamic";

export default async function PromoDetailPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = await params;
    const supabase = await createClient();

    const { data: promo, error } = await supabase
        .from("active_promos")
        .select(
            `
      id,
      promo_name,
      status,
      start_date,
      end_date,
      active_promo_items (
        id,
        promo_id,
        hs_code,
        promo_price,
        ceo_validated_price
      )
    `
        )
        .eq("id", id)
        .single();

    if (error || !promo) {
        notFound();
    }

    return (
        <PromoDetailClient
            promo={{
                id: promo.id,
                promo_name: promo.promo_name,
                status: (promo.status ?? "active") as PromoStatus,
                start_date: promo.start_date,
                end_date: promo.end_date,
            }}
            initialSavedItems={(promo.active_promo_items ?? []).map((item) => ({
                id: item.id,
                promo_id: item.promo_id,
                hs_code: item.hs_code,
                promo_price: Number(item.promo_price ?? 0),
                ceo_validated_price:
                    item.ceo_validated_price !== null &&
                        item.ceo_validated_price !== undefined
                        ? Number(item.ceo_validated_price)
                        : null,
            }))}
        />
    );
}