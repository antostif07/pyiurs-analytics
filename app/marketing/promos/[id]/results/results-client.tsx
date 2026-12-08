"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
    ArrowLeft,
    BarChart3,
    CheckCircle2,
    Coins,
    Layers,
    Package,
    Store,
    TrendingUp,
} from "lucide-react";
import ReportPageHeader from "@/components/new-ui/layout/report-page-header";
import { ReportSection } from "@/components/new-ui/layout/report-section";
import CeoKpiCard from "@/app/ceo-report/_components/ceo-kpi-card";
import { Button } from "@/components/ui/button";
import { formatDateShort, formatUsd } from "../_components/types";
import {
    HsResultsTable,
    RecentSalesTable,
    ShopsBreakdownTable,
} from "./_components/results-tables";
import { PromoResultsResponse } from "../../_lib/types";

type ResultsTab = "hs" | "shops";

export default function PromoResultsClient({
    promoId,
    promoName,
    startDate,
    endDate,
}: {
    promoId: string;
    promoName: string;
    startDate: string | null;
    endDate: string | null;
}) {
    const router = useRouter();
    const queryClient = useQueryClient();
    const [activeTab, setActiveTab] = useState<ResultsTab>("hs");

    const queryKey = ["marketing", "promo-results", promoId] as const;

    const { data, isLoading, error } = useQuery<PromoResultsResponse>({
        queryKey,
        queryFn: async () => {
            const res = await fetch(`/api/marketing/promos/${promoId}/results`);
            if (!res.ok) throw new Error("Impossible de charger les résultats POS");
            return res.json();
        },
        staleTime: 3 * 60 * 1000,
        refetchOnWindowFocus: false,
        retry: 1,
    });

    const handleRefresh = async () => {
        const res = await fetch(`/api/marketing/promos/${promoId}/results?refresh=1`);
        if (!res.ok) {
            toast.error("Échec du rafraîchissement Odoo");
            return;
        }
        const fresh = (await res.json()) as PromoResultsResponse;
        queryClient.setQueryData(queryKey, fresh);
        toast.success("Résultats POS actualisés");
    };

    const kpis = data?.kpis;
    const badgeInfo = data
        ? data.trackingSource === "odoo_tag"
            ? { label: `Tag: ${data.promoSlug} (${data.taggedProductsCount})`, tone: "emerald" as const }
            : { label: "Suivi HS Codes (tag non importé)", tone: "amber" as const }
        : { label: "Chargement...", tone: "sky" as const };

    return (
        <div>
            <ReportPageHeader
                title={`Résultats — ${promoName}`}
                subtitle={`Période : ${formatDateShort(startDate)} → ${formatDateShort(endDate)}`}
                badge={badgeInfo}
                onRefresh={handleRefresh}
                extraActions={
                    <div className="flex items-center gap-2">
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => router.push(`/marketing/promos/${promoId}`)}
                            className="h-7 px-2.5 text-[11px] gap-1"
                        >
                            <ArrowLeft className="w-3.5 h-3.5" /> Retour Campagne
                        </Button>
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => router.push("/marketing/promos")}
                            className="h-7 px-2.5 text-[11px]"
                        >
                            Toutes les Promos
                        </Button>
                    </div>
                }
            />

            <div className="p-4 sm:p-5 space-y-4">
                {error && (
                    <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-600">
                        {error instanceof Error ? error.message : "Erreur de chargement"}
                    </div>
                )}

                {/* KPIs */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <CeoKpiCard
                        isLoading={isLoading}
                        label="Unités Vendues"
                        value={String(kpis?.totalQtySold ?? 0)}
                        subtitle={`${kpis?.sellThroughPct ?? 0}% écoulé • ${kpis?.totalRemainingStock ?? 0} restant`}
                        icon={<Package className="w-3.5 h-3.5" />}
                        iconColor="text-indigo-600 dark:text-indigo-400"
                        iconBg="bg-indigo-50 dark:bg-indigo-950/50"
                    />
                    <CeoKpiCard
                        isLoading={isLoading}
                        label="CA Généré (TTC)"
                        value={formatUsd(kpis?.totalRevenueTtc ?? 0)}
                        subtitle={`${kpis?.ordersCount ?? 0} ticket(s) POS`}
                        icon={<Coins className="w-3.5 h-3.5" />}
                        iconColor="text-emerald-600 dark:text-emerald-400"
                        iconBg="bg-emerald-50 dark:bg-emerald-950/50"
                    />
                    <CeoKpiCard
                        isLoading={isLoading}
                        label="Marge Estimée (HT)"
                        value={formatUsd(kpis?.totalMarginHt ?? 0)}
                        subtitle={`Taux : ${kpis?.marginPct ?? 0}% • Coût : ${formatUsd(kpis?.totalCost ?? 0)}`}
                        icon={<TrendingUp className="w-3.5 h-3.5" />}
                        iconColor="text-sky-600 dark:text-sky-400"
                        iconBg="bg-sky-50 dark:bg-sky-950/50"
                    />
                    <CeoKpiCard
                        isLoading={isLoading}
                        label="HS Codes Vendus"
                        value={`${kpis?.soldHsCount ?? 0} / ${kpis?.totalHsCount ?? 0}`}
                        subtitle="Ayant généré au moins 1 vente"
                        icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                        iconColor="text-violet-600 dark:text-violet-400"
                        iconBg="bg-violet-50 dark:bg-violet-950/50"
                    />
                </div>

                {/* Tabs */}
                <div className="flex items-center gap-1 border-b border-border/60">
                    <button
                        type="button"
                        onClick={() => setActiveTab("hs")}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition-colors ${activeTab === "hs"
                            ? "border-indigo-600 text-foreground"
                            : "border-transparent text-muted-foreground hover:text-foreground"
                            }`}
                    >
                        <Layers className="w-3.5 h-3.5" />
                        Performance par HS Code
                        <span className="ml-1 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-mono">
                            {data?.byHsCode.length ?? 0}
                        </span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setActiveTab("shops")}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition-colors ${activeTab === "shops"
                            ? "border-indigo-600 text-foreground"
                            : "border-transparent text-muted-foreground hover:text-foreground"
                            }`}
                    >
                        <Store className="w-3.5 h-3.5" />
                        Boutiques &amp; Journal des Ventes
                        <span className="ml-1 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-mono">
                            {data?.recentSales.length ?? 0}
                        </span>
                    </button>
                </div>

                {isLoading ? (
                    <div className="rounded-lg border border-border/60 bg-card p-10 text-center text-xs text-muted-foreground">
                        <BarChart3 className="w-5 h-5 mx-auto mb-2 animate-pulse text-indigo-500" />
                        Analyse des ventes POS Odoo en cours...
                    </div>
                ) : activeTab === "hs" ? (
                    <HsResultsTable rows={data?.byHsCode ?? []} />
                ) : (
                    <div className="space-y-4">
                        <ReportSection index={1} title="Ventes par Boutique">
                            <ShopsBreakdownTable rows={data?.byShop ?? []} />
                        </ReportSection>
                        <ReportSection index={2} title="Dernières lignes vendues (POS)">
                            <RecentSalesTable rows={data?.recentSales ?? []} />
                        </ReportSection>
                    </div>
                )}
            </div>
        </div>
    );
}