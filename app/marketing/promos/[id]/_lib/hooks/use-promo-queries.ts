"use client";

import { useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CatalogHsRow, FullCatalogResponse } from "../../../_lib/promo-odoo";

export const PROMO_CATALOG_QUERY_KEY = ["marketing", "promo-catalog"] as const;

export function usePromoCatalog() {
    const queryClient = useQueryClient();

    const query = useQuery<FullCatalogResponse>({
        queryKey: PROMO_CATALOG_QUERY_KEY,
        queryFn: async () => {
            const res = await fetch("/api/marketing/promos/catalog");
            if (!res.ok) throw new Error("Impossible de charger le catalogue Odoo");
            return res.json();
        },
        staleTime: 5 * 60 * 1000,
        gcTime: 15 * 60 * 1000,
        refetchOnWindowFocus: false,
        retry: 1,
    });

    const forceRefresh = async () => {
        const res = await fetch("/api/marketing/promos/catalog?refresh=1");
        if (!res.ok) throw new Error("Erreur lors du rafraîchissement Odoo");
        const fresh = (await res.json()) as FullCatalogResponse;
        queryClient.setQueryData(PROMO_CATALOG_QUERY_KEY, fresh);
        return fresh;
    };

    return { ...query, forceRefresh };
}

export function useMissingPromoItemsDetails(
    hsCodes: string[],
    catalogRows: CatalogHsRow[] | undefined,
    catalogFetched: boolean
) {
    const catalogByHs = useMemo(() => {
        const map = new Map<string, CatalogHsRow[]>();
        for (const r of catalogRows ?? []) {
            const list = map.get(r.hs_code) ?? [];
            list.push(r);
            map.set(r.hs_code, list);
        }
        return map;
    }, [catalogRows]);

    const missingCodes = useMemo(() => {
        if (!catalogFetched) return [];
        return Array.from(
            new Set(hsCodes.filter((code) => !catalogByHs.has(code)))
        ).sort();
    }, [hsCodes, catalogByHs, catalogFetched]);

    const missingQuery = useQuery<Record<string, CatalogHsRow[]>>({
        queryKey: ["marketing", "promo-missing-details", missingCodes],
        enabled: catalogFetched && missingCodes.length > 0,
        queryFn: async () => {
            const res = await fetch("/api/marketing/promos/items-details", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ hsCodes: missingCodes }),
            });
            if (!res.ok) throw new Error("Erreur chargement détails articles promo");
            const json = (await res.json()) as {
                details: Record<string, CatalogHsRow[]>;
            };
            return json.details;
        },
        staleTime: 5 * 60 * 1000,
        refetchOnWindowFocus: false,
        retry: 1,
    });

    const missingDetails: Record<string, CatalogHsRow[]> =
        missingQuery.data ?? {};
    return { catalogByHs, missingDetails };
}