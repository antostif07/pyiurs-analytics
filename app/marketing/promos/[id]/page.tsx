import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import {
    buildPromoImageUrl,
    getCatalogFilterOptions,
    getCatalogPageByHsCode,
    getOdooDetailsByHsCodes,
} from "../_lib/promo-odoo";
import PromoDetailClient, {
    type SelectedPromoItemView,
} from "./promo-detail-client";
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
        promo_price
      )
    `
        )
        .eq("id", id)
        .single();

    if (error || !promo) {
        notFound();
    }

    const rawItems = promo.active_promo_items ?? [];
    const hsCodes = rawItems.map((i) => i.hs_code);

    const [filterOptions, initialCatalog, odooByHs] = await Promise.all([
        getCatalogFilterOptions(),
        getCatalogPageByHsCode({ page: 1, pageSize: 15 }),
        getOdooDetailsByHsCodes(hsCodes),
    ]);

    const selectedItems: SelectedPromoItemView[] = rawItems.map((item) => {
        const matches = odooByHs.get(item.hs_code) ?? [];
        const first = matches[0];
        const totalStock = matches.reduce((s, m) => s + m.totalStock, 0);
        const variantCount = matches.reduce((s, m) => s + m.variantCount, 0);

        return {
            id: item.id,
            promo_id: item.promo_id,
            hs_code: item.hs_code,
            promo_price: Number(item.promo_price ?? 0),
            imageUrl: first?.imageUrl ?? buildPromoImageUrl(item.hs_code, ""),
            color: matches.map((m) => m.color).filter(Boolean).join(", "),
            cost: first?.cost ?? 0,
            currentPrice: first?.currentPrice ?? 0,
            totalStock,
            variantCount,
            createDate: first?.createDate ?? null,
        };
    });

    return (
        <PromoDetailClient
            initial={{
                promo: {
                    id: promo.id,
                    promo_name: promo.promo_name,
                    status: (promo.status ?? "active") as PromoStatus,
                    start_date: promo.start_date,
                    end_date: promo.end_date,
                },
                selectedItems,
                initialCatalog,
                filterOptions,
            }}
        />
    );
}