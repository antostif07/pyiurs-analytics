"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
    ArrowLeft,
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
    updatePromoItemPriceAction,
    updatePromoStatusAction,
    type PromoStatus,
} from "../actions";
import type { CatalogHsRow, CatalogPageResult } from "../_lib/promo-odoo";
import CatalogTabTable from "./_components/catalog-tab-table";
import PromoItemsTabTable from "./_components/promo-items-tab-table";
import {
    formatDateShort,
    type PromoDetailInitial,
    type SelectedPromoItemView,
} from "./_components/types";

export type { PromoDetailInitial, SelectedPromoItemView };

type ActiveTab = "catalog" | "selected";

export default function PromoDetailClient({
    initial,
}: {
    initial: PromoDetailInitial;
}) {
    const router = useRouter();
    const [isPending, startTransition] = useTransition();
    const { promo, filterOptions } = initial;

    const [activeTab, setActiveTab] = useState<ActiveTab>("catalog");

    // État Catalogue (Tab 1)
    const [catalog, setCatalog] = useState<CatalogPageResult>(
        initial.initialCatalog
    );
    const [catalogLoading, setCatalogLoading] = useState(false);
    const [searchInput, setSearchInput] = useState("");
    const [appliedSearch, setAppliedSearch] = useState("");
    const [shopId, setShopId] = useState("all");
    const [categoryId, setCategoryId] = useState("all");
    const [segment, setSegment] = useState("all");
    const [brandId, setBrandId] = useState("all");
    const [page, setPage] = useState(1);

    // État Articles Promo (Tab 2)
    const [selectedItems, setSelectedItems] = useState<SelectedPromoItemView[]>(
        initial.selectedItems
    );
    const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>(() => {
        const map: Record<string, string> = {};
        for (const item of initial.selectedItems) {
            map[item.id] = String(item.promo_price);
        }
        return map;
    });
    const [addingHs, setAddingHs] = useState<string | null>(null);
    const [savingItemId, setSavingItemId] = useState<string | null>(null);

    useEffect(() => {
        setSelectedItems(initial.selectedItems);
        const map: Record<string, string> = {};
        for (const item of initial.selectedItems) {
            map[item.id] = String(item.promo_price);
        }
        setPriceDrafts(map);
    }, [initial.selectedItems]);

    const selectedHsSet = useMemo(
        () => new Set(selectedItems.map((i) => i.hs_code)),
        [selectedItems]
    );

    const fetchCatalog = useCallback(
        async (p: {
            page: number;
            search: string;
            shopId: string;
            categoryId: string;
            segment: string;
            brandId: string;
            refresh?: boolean;
        }) => {
            setCatalogLoading(true);
            try {
                const params = new URLSearchParams({
                    page: String(p.page),
                    pageSize: "15",
                    search: p.search,
                    shopId: p.shopId,
                    categoryId: p.categoryId,
                    segment: p.segment,
                    brandId: p.brandId,
                });
                if (p.refresh) params.set("refresh", "1");

                const res = await fetch(
                    `/api/marketing/promos/catalog?${params.toString()}`
                );
                if (!res.ok) throw new Error("Impossible de charger le catalogue Odoo");
                setCatalog((await res.json()) as CatalogPageResult);
            } catch (err) {
                toast.error(
                    err instanceof Error ? err.message : "Erreur chargement catalogue"
                );
            } finally {
                setCatalogLoading(false);
            }
        },
        []
    );

    const hasActiveFilters =
        appliedSearch.trim() !== "" ||
        shopId !== "all" ||
        categoryId !== "all" ||
        segment !== "all" ||
        brandId !== "all";

    const handleAddToPromo = useCallback(
        async (row: CatalogHsRow) => {
            setAddingHs(row.hs_code);
            const res = await addPromoItemAction({
                promo_id: promo.id,
                hs_code: row.hs_code,
                promo_price: row.currentPrice,
                product_ids: row.productIds,
            });
            setAddingHs(null);

            if (!res.ok || !res.data) {
                toast.error(res.ok ? "Erreur ajout" : res.error);
                return;
            }

            const newItem: SelectedPromoItemView = {
                id: res.data.id,
                promo_id: promo.id,
                hs_code: row.hs_code,
                promo_price: res.data.promo_price,
                imageUrl: row.imageUrl,
                color: row.color,
                createDate: row.createDate,
                cost: row.cost,
                currentPrice: row.currentPrice,
                totalStock: row.totalStock,
                variantCount: row.variantCount,
            };

            setSelectedItems((prev) => [...prev, newItem]);
            setPriceDrafts((prev) => ({
                ...prev,
                [newItem.id]: String(newItem.promo_price),
            }));
            toast.success(`${row.hs_code} ajouté à la promotion`);
        },
        [promo.id]
    );

    const handleSavePrice = useCallback(
        async (item: SelectedPromoItemView) => {
            const raw = priceDrafts[item.id] ?? String(item.promo_price);
            const newPrice = Number(raw);
            if (!Number.isFinite(newPrice) || newPrice < 0) {
                toast.error("Veuillez saisir un prix valide.");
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

            setSelectedItems((prev) =>
                prev.map((it) =>
                    it.id === item.id ? { ...it, promo_price: newPrice } : it
                )
            );
            toast.success(`Prix promo mis à jour pour ${item.hs_code}`);
        },
        [priceDrafts, promo.id]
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
            setSelectedItems((prev) => prev.filter((it) => it.id !== item.id));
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

    const handleExportExcel = () => {
        if (selectedItems.length === 0) {
            toast.error("Ajoutez au moins un code HS avant d'exporter.");
            return;
        }
        window.location.href = `/api/marketing/promos/${promo.id}/export`;
    };

    const totalSelectedStock = selectedItems.reduce(
        (s, i) => s + i.totalStock,
        0
    );
    const totalSelectedVariants = selectedItems.reduce(
        (s, i) => s + i.variantCount,
        0
    );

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
                    await fetchCatalog({
                        page,
                        search: appliedSearch,
                        shopId,
                        categoryId,
                        segment,
                        brandId,
                        refresh: true,
                    });
                    startTransition(() => router.refresh());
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
                            onClick={handleExportExcel}
                            className="h-7 px-2.5 text-[11px] gap-1.5 bg-emerald-600 hover:bg-emerald-700"
                        >
                            <Download className="w-3.5 h-3.5" /> Export Excel Odoo
                        </Button>
                    </div>
                }
            />

            <div className="p-4 sm:p-5 space-y-4">
                {/* KPIs */}
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
                    <CeoKpiCard
                        label="HS Codes dans la Promo"
                        value={String(selectedItems.length)}
                        subtitle={`${totalSelectedVariants} variante(s) Odoo au total`}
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
                        value={selectedItems.length > 0 ? "Prêt" : "Vide"}
                        subtitle="ID Externe + Étiquette + Nom"
                        icon={<Download className="w-3.5 h-3.5" />}
                        iconColor="text-emerald-600 dark:text-emerald-400"
                        iconBg="bg-emerald-50 dark:bg-emerald-950/50"
                    />
                </div>

                {/* Navigation par Tabs */}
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
                            {catalog.totalHsCodes}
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
                            className={`ml-1 rounded-full px-1.5 py-0.5 text-[10px] font-mono ${selectedItems.length > 0
                                    ? "bg-indigo-600 text-white"
                                    : "bg-muted text-muted-foreground"
                                }`}
                        >
                            {selectedItems.length}
                        </span>
                    </button>
                </div>

                {/* Contenu de l'onglet actif */}
                {activeTab === "catalog" ? (
                    <CatalogTabTable
                        catalog={catalog}
                        filterOptions={filterOptions}
                        loading={catalogLoading}
                        page={page}
                        searchInput={searchInput}
                        shopId={shopId}
                        categoryId={categoryId}
                        segment={segment}
                        brandId={brandId}
                        hasActiveFilters={hasActiveFilters}
                        selectedHsSet={selectedHsSet}
                        addingHs={addingHs}
                        onSearchInputChange={setSearchInput}
                        onSearchSubmit={(e) => {
                            e.preventDefault();
                            setPage(1);
                            setAppliedSearch(searchInput);
                            fetchCatalog({
                                page: 1,
                                search: searchInput,
                                shopId,
                                categoryId,
                                segment,
                                brandId,
                            });
                        }}
                        onShopChange={(val) => {
                            setShopId(val);
                            setPage(1);
                            fetchCatalog({
                                page: 1,
                                search: appliedSearch,
                                shopId: val,
                                categoryId,
                                segment,
                                brandId,
                            });
                        }}
                        onCategoryChange={(val) => {
                            setCategoryId(val);
                            setPage(1);
                            fetchCatalog({
                                page: 1,
                                search: appliedSearch,
                                shopId,
                                categoryId: val,
                                segment,
                                brandId,
                            });
                        }}
                        onSegmentChange={(val) => {
                            setSegment(val);
                            setPage(1);
                            fetchCatalog({
                                page: 1,
                                search: appliedSearch,
                                shopId,
                                categoryId,
                                segment: val,
                                brandId,
                            });
                        }}
                        onBrandChange={(val) => {
                            setBrandId(val);
                            setPage(1);
                            fetchCatalog({
                                page: 1,
                                search: appliedSearch,
                                shopId,
                                categoryId,
                                segment,
                                brandId: val,
                            });
                        }}
                        onResetFilters={() => {
                            setSearchInput("");
                            setAppliedSearch("");
                            setShopId("all");
                            setCategoryId("all");
                            setSegment("all");
                            setBrandId("all");
                            setPage(1);
                            fetchCatalog({
                                page: 1,
                                search: "",
                                shopId: "all",
                                categoryId: "all",
                                segment: "all",
                                brandId: "all",
                            });
                        }}
                        onPageChange={(nextPage) => {
                            setPage(nextPage);
                            fetchCatalog({
                                page: nextPage,
                                search: appliedSearch,
                                shopId,
                                categoryId,
                                segment,
                                brandId,
                            });
                        }}
                        onAddToPromo={handleAddToPromo}
                    />
                ) : (
                    <PromoItemsTabTable
                        items={selectedItems}
                        priceDrafts={priceDrafts}
                        savingItemId={savingItemId}
                        onDraftChange={(id, val) =>
                            setPriceDrafts((prev) => ({ ...prev, [id]: val }))
                        }
                        onSavePrice={handleSavePrice}
                        onRemoveItem={handleRemoveItem}
                    />
                )}
            </div>
        </div>
    );
}