"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
    ArrowLeft,
    BarChart3,
    Download,
    Layers,
    ListChecks,
    Package,
    Pause,
    Play,
    Tag,
} from "lucide-react";
import ReportPageHeader from "@/components/new-ui/layout/report-page-header";
import CeoKpiCard from "@/app/ceo-report/_components/ceo-kpi-card";
import { Button } from "@/components/ui/button";
import {
    addPromoItemAction,
    removePromoItemAction,
    updatePromoItemCeoPriceAction,
    updatePromoItemPriceAction,
    updatePromoStatusAction,
    type PromoStatus,
} from "../actions";
import CatalogTabTable from "./_components/catalog-tab-table";
import PromoItemsTabTable from "./_components/promo-items-tab-table";
import {
    buildPromoImageUrl,
    formatDateShort,
    type PromoMeta,
    type SavedPromoItem,
    type SelectedPromoItemView,
} from "./_components/types";
import { useMissingPromoItemsDetails, usePromoCatalog } from "./_lib/hooks/use-promo-queries";
import { CatalogHsRow } from "../_lib/types";

type ActiveTab = "catalog" | "selected";

export default function PromoDetailClient({
    promo,
    initialSavedItems,
}: {
    promo: PromoMeta;
    initialSavedItems: SavedPromoItem[];
}) {
    const router = useRouter();
    const [isPending, startTransition] = useTransition();
    const [activeTab, setActiveTab] = useState<ActiveTab>("catalog");

    const catalogQuery = usePromoCatalog();
    const catalogRows = catalogQuery.data?.rows ?? [];
    const filterOptions = catalogQuery.data?.filterOptions ?? {
        shops: [],
        categories: [],
        segments: [],
        brands: [],
    };

    const [savedItems, setSavedItems] =
        useState<SavedPromoItem[]>(initialSavedItems);

    const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>(() => {
        const map: Record<string, string> = {};
        for (const item of initialSavedItems) {
            map[item.id] = String(item.promo_price);
        }
        return map;
    });

    const [ceoDrafts, setCeoDrafts] = useState<Record<string, string>>(() => {
        const map: Record<string, string> = {};
        for (const item of initialSavedItems) {
            map[item.id] =
                item.ceo_validated_price !== null
                    ? String(item.ceo_validated_price)
                    : "";
        }
        return map;
    });

    const [addingHs, setAddingHs] = useState<string | null>(null);
    const [savingItemId, setSavingItemId] = useState<string | null>(null);
    const [savingCeoItemId, setSavingCeoItemId] = useState<string | null>(null);

    useEffect(() => {
        setSavedItems(initialSavedItems);

        const priceMap: Record<string, string> = {};
        const ceoMap: Record<string, string> = {};
        for (const item of initialSavedItems) {
            priceMap[item.id] = String(item.promo_price);
            ceoMap[item.id] =
                item.ceo_validated_price !== null
                    ? String(item.ceo_validated_price)
                    : "";
        }
        setPriceDrafts(priceMap);
        setCeoDrafts(ceoMap);
    }, [initialSavedItems]);

    const savedHsCodes = useMemo(
        () => savedItems.map((i) => i.hs_code),
        [savedItems]
    );

    const { catalogByHs, missingDetails } = useMissingPromoItemsDetails(
        savedHsCodes,
        catalogQuery.data?.rows,
        Boolean(catalogQuery.data)
    );

    const selectedItems = useMemo<SelectedPromoItemView[]>(() => {
        return savedItems.map((item) => {
            const matches: CatalogHsRow[] =
                catalogByHs.get(item.hs_code) ?? missingDetails[item.hs_code] ?? [];
            const first = matches[0];
            return {
                ...item,
                imageUrl: first?.imageUrl ?? buildPromoImageUrl(item.hs_code, ""),
                color: matches.map((m) => m.color).filter(Boolean).join(", "),
                category: first?.category ?? "",
                segment: first?.segment ?? "",
                brand: first?.brand ?? "",
                cost: first?.cost ?? 0,
                oldPrice: first?.oldPrice ?? 0,
                currentPrice: first?.currentPrice ?? 0,
                displayPrice: first?.displayPrice ?? 0,
                totalStock: matches.reduce((s: number, m: CatalogHsRow) => s + m.totalStock, 0),
                variantCount: matches.reduce((s: number, m: CatalogHsRow) => s + m.variantCount, 0),
                createDate: first?.createDate ?? null,
            };
        });
    }, [savedItems, catalogByHs, missingDetails]);

    const selectedHsSet = useMemo(
        () => new Set(savedItems.map((i) => i.hs_code)),
        [savedItems]
    );

    const handleAddToPromo = useCallback(
        async (row: CatalogHsRow) => {
            setAddingHs(row.hs_code);
            const res = await addPromoItemAction({
                promo_id: promo.id,
                hs_code: row.hs_code,
                promo_price: row.displayPrice,
                product_ids: row.productIds,
            });
            setAddingHs(null);

            if (!res.ok || !res.data) {
                toast.error(res.ok ? "Erreur ajout" : res.error);
                return;
            }

            const added: SavedPromoItem = {
                id: res.data.id,
                promo_id: promo.id,
                hs_code: row.hs_code,
                promo_price: res.data.promo_price,
                ceo_validated_price: res.data.ceo_validated_price ?? null,
            };
            setSavedItems((prev) => [...prev, added]);
            setPriceDrafts((prev) => ({
                ...prev,
                [added.id]: String(added.promo_price),
            }));
            setCeoDrafts((prev) => ({ ...prev, [added.id]: "" }));
            toast.success(`${row.hs_code} ajouté à la promotion`);
        },
        [promo.id]
    );

    const handleSavePrice = useCallback(
        async (item: SelectedPromoItemView) => {
            const raw = priceDrafts[item.id] ?? String(item.promo_price);
            const newPrice = Number(raw);
            if (!Number.isFinite(newPrice) || newPrice < 0) {
                toast.error("Veuillez saisir un prix marketing valide.");
                return;
            }

            setSavingItemId(item.id);
            const res = await updatePromoItemPriceAction({
                item_id: item.id,
                promo_id: promo.id,
                promo_price: newPrice,
            });
            setSavingItemId(null);

            if (!res.ok) {
                toast.error(res.error);
                return;
            }

            setSavedItems((prev) =>
                prev.map((it) =>
                    it.id === item.id ? { ...it, promo_price: newPrice } : it
                )
            );
            toast.success(`Prix marketing mis à jour pour ${item.hs_code}`);
        },
        [priceDrafts, promo.id]
    );

    const handleSaveCeoPrice = useCallback(
        async (item: SelectedPromoItemView, forceNull = false) => {
            const raw = forceNull ? "" : (ceoDrafts[item.id] ?? "").trim();

            let nextCeoPrice: number | null = null;
            if (raw !== "") {
                const parsed = Number(raw);
                if (!Number.isFinite(parsed) || parsed < 0) {
                    toast.error("Veuillez saisir un prix CEO valide.");
                    return;
                }
                nextCeoPrice = parsed;
            }

            setSavingCeoItemId(item.id);
            const res = await updatePromoItemCeoPriceAction({
                item_id: item.id,
                promo_id: promo.id,
                ceo_validated_price: nextCeoPrice,
            });
            setSavingCeoItemId(null);

            if (!res.ok) {
                toast.error(res.error);
                return;
            }

            setSavedItems((prev) =>
                prev.map((it) =>
                    it.id === item.id ? { ...it, ceo_validated_price: nextCeoPrice } : it
                )
            );
            setCeoDrafts((prev) => ({
                ...prev,
                [item.id]: nextCeoPrice !== null ? String(nextCeoPrice) : "",
            }));
            toast.success(
                nextCeoPrice !== null
                    ? `Prix CEO validé (${nextCeoPrice} $) pour ${item.hs_code}`
                    : `Prix CEO effacé pour ${item.hs_code} (retour au prix marketing)`
            );
        },
        [ceoDrafts, promo.id]
    );

    const handleRemoveItem = useCallback(
        async (item: SelectedPromoItemView) => {
            const res = await removePromoItemAction({
                item_id: item.id,
                promo_id: promo.id,
            });
            if (!res.ok) {
                toast.error(res.error);
                return;
            }
            setSavedItems((prev) => prev.filter((it) => it.id !== item.id));
            toast.success(`${item.hs_code} retiré de la promo`);
        },
        [promo.id]
    );

    const handleToggleStatus = async () => {
        const next: PromoStatus = promo.status === "active" ? "paused" : "active";
        const res = await updatePromoStatusAction(promo.id, next);
        if (!res.ok) {
            toast.error(res.error);
            return;
        }
        toast.success(
            next === "active" ? "Promotion activée" : "Promotion mise en pause"
        );
        startTransition(() => router.refresh());
    };

    const handleExportExcel = (onlyAvailable = false) => {
        if (savedItems.length === 0) {
            toast.error("Ajoutez au moins un code HS avant d'exporter.");
            return;
        }
        const qs = onlyAvailable ? "?onlyAvailable=1" : "";
        window.location.href = `/api/marketing/promos/${promo.id}/export${qs}`;
    };

    const totalSelectedStock = selectedItems.reduce(
        (s, i) => s + i.totalStock,
        0
    );
    const totalSelectedVariants = selectedItems.reduce(
        (s, i) => s + i.variantCount,
        0
    );
    const ceoValidatedCount = savedItems.filter(
        (i) => i.ceo_validated_price !== null
    ).length;

    return (
        <div>
            <ReportPageHeader
                title={promo.promo_name}
                subtitle={`Du ${formatDateShort(promo.start_date)} au ${formatDateShort(promo.end_date)}`}
                badge={{
                    label:
                        promo.status === "active"
                            ? "Active"
                            : promo.status === "paused"
                                ? "En pause"
                                : "Expirée",
                    tone: promo.status === "active" ? "emerald" : "amber",
                }}
                onRefresh={async () => {
                    await catalogQuery.forceRefresh();
                    startTransition(() => router.refresh());
                    toast.success("Catalogue Odoo actualisé");
                }}
                extraActions={
                    <div className="flex items-center gap-2">
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => router.push("/marketing/promos")}
                            className="h-7 px-2.5 text-[11px] gap-1"
                        >
                            <ArrowLeft className="w-3.5 h-3.5" /> Liste
                        </Button>
                        {promo.status !== "expired" && (
                            <Button
                                size="sm"
                                variant="outline"
                                disabled={isPending}
                                onClick={handleToggleStatus}
                                className="h-7 px-2.5 text-[11px] gap-1"
                            >
                                {promo.status === "active" ? (
                                    <>
                                        <Pause className="w-3 h-3" /> Pause
                                    </>
                                ) : (
                                    <>
                                        <Play className="w-3 h-3" /> Activer
                                    </>
                                )}
                            </Button>
                        )}
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleExportExcel(false)}
                            className="h-7 px-2.5 text-[11px] gap-1.5"
                            title="Exporter tous les produits des HS Codes de la promo"
                        >
                            <Download className="w-3.5 h-3.5" /> Export Tous
                        </Button>
                        <Button
                            size="sm"
                            onClick={() => handleExportExcel(true)}
                            className="h-7 px-2.5 text-[11px] gap-1.5 bg-emerald-600 hover:bg-emerald-700"
                            title="Exporter uniquement les variantes avec stock > 0"
                        >
                            <Download className="w-3.5 h-3.5" /> Export Disponibles
                        </Button>
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => router.push(`/marketing/promos/${promo.id}/results`)}
                            className="h-7 px-2.5 text-[11px] gap-1 text-indigo-600 border-indigo-200 hover:bg-indigo-50 dark:border-indigo-900 dark:hover:bg-indigo-950/40"
                        >
                            <BarChart3 className="w-3.5 h-3.5" /> Résultats
                        </Button>
                    </div>
                }
            />

            <div className="p-4 sm:p-5 space-y-4">
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
                    <CeoKpiCard
                        label="HS Codes dans la Promo"
                        value={String(savedItems.length)}
                        subtitle={`${totalSelectedVariants} var. • ${ceoValidatedCount} validé(s) CEO`}
                        icon={<Tag className="w-3.5 h-3.5" />}
                        iconColor="text-indigo-600 dark:text-indigo-400"
                        iconBg="bg-indigo-50 dark:bg-indigo-950/50"
                    />
                    <CeoKpiCard
                        label="Stock Total Ciblé"
                        value={totalSelectedStock.toLocaleString("fr-FR")}
                        subtitle="Somme entrepôts actifs"
                        icon={<Package className="w-3.5 h-3.5" />}
                        iconColor="text-sky-600 dark:text-sky-400"
                        iconBg="bg-sky-50 dark:bg-sky-950/50"
                    />
                    <CeoKpiCard
                        label="Export Odoo"
                        value={savedItems.length > 0 ? "Prêt" : "Vide"}
                        subtitle="Priorité : Prix CEO sinon Prix Marketing"
                        icon={<Download className="w-3.5 h-3.5" />}
                        iconColor="text-emerald-600 dark:text-emerald-400"
                        iconBg="bg-emerald-50 dark:bg-emerald-950/50"
                    />
                </div>

                {/* Tabs */}
                <div className="flex items-center gap-1 border-b border-border/60">
                    <button
                        type="button"
                        onClick={() => setActiveTab("catalog")}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition-colors ${activeTab === "catalog"
                            ? "border-indigo-600 text-foreground"
                            : "border-transparent text-muted-foreground hover:text-foreground"
                            }`}
                    >
                        <Layers className="w-3.5 h-3.5" />
                        Catalogue Odoo
                        <span className="ml-1 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-mono">
                            {catalogQuery.isLoading ? "..." : catalogRows.length}
                        </span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setActiveTab("selected")}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition-colors ${activeTab === "selected"
                            ? "border-indigo-600 text-foreground"
                            : "border-transparent text-muted-foreground hover:text-foreground"
                            }`}
                    >
                        <ListChecks className="w-3.5 h-3.5" />
                        Articles dans la Promo
                        <span
                            className={`ml-1 rounded-full px-1.5 py-0.5 text-[10px] font-mono ${savedItems.length > 0
                                ? "bg-indigo-600 text-white"
                                : "bg-muted text-muted-foreground"
                                }`}
                        >
                            {savedItems.length}
                        </span>
                    </button>
                </div>

                {activeTab === "catalog" ? (
                    <CatalogTabTable
                        rows={catalogRows}
                        filterOptions={filterOptions}
                        loading={catalogQuery.isLoading}
                        selectedHsSet={selectedHsSet}
                        addingHs={addingHs}
                        onAddToPromo={handleAddToPromo}
                    />
                ) : (
                    <PromoItemsTabTable
                        items={selectedItems}
                        priceDrafts={priceDrafts}
                        ceoDrafts={ceoDrafts}
                        savingItemId={savingItemId}
                        savingCeoItemId={savingCeoItemId}
                        onDraftChange={(id, val) =>
                            setPriceDrafts((prev) => ({ ...prev, [id]: val }))
                        }
                        onCeoDraftChange={(id, val) =>
                            setCeoDrafts((prev) => ({ ...prev, [id]: val }))
                        }
                        onSavePrice={handleSavePrice}
                        onSaveCeoPrice={handleSaveCeoPrice}
                        onRemoveItem={handleRemoveItem}
                    />
                )}
            </div>
        </div>
    );
}