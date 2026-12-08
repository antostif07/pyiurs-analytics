import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import PromoResultsClient from "./results-client";

export const metadata: Metadata = {
    title: "Résultats Campagne",
};

export const dynamic = "force-dynamic";

export default async function PromoResultsPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = await params;
    const supabase = await createClient();

    const { data: promo, error } = await supabase
        .from("active_promos")
        .select("id, promo_name, start_date, end_date")
        .eq("id", id)
        .single();

    if (error || !promo) {
        notFound();
    }

    return (
        <PromoResultsClient
            promoId={promo.id}
            promoName={promo.promo_name}
            startDate={promo.start_date}
            endDate={promo.end_date}
        />
    );
}