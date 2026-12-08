"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
    AlertTriangle,
    CheckCircle2,
    Download,
    ExternalLink,
    Package,
    Pause,
    Play,
    Plus,
    Search,
    Tag,
    Trash2,
    Loader2,
    BarChart3,
} from "lucide-react";
import ReportPageHeader from "@/components/new-ui/layout/report-page-header";
import { ReportSection } from "@/components/new-ui/layout/report-section";
import CeoKpiCard from "@/app/ceo-report/_components/ceo-kpi-card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import {
    deletePromoAction,
    updatePromoStatusAction,
    type PromoStatus,
} from "./actions";

export interface PromoItemRecord {
    id: string;
    promo_id: string;
    hs_code: string;
    promo_price: number;
}

export interface PromoRecord {
    id: string;
    created_at: string;
    promo_name: string;
    discount_percent: number;
    initial_stock: number;
    sold_stock: number;
    product_ids: number[];
    hs_codes: string[];
    status: PromoStatus;
    start_date: string | null;
    end_date: string | null;
    items: PromoItemRecord[];
}

type StatusFilter = "all" | PromoStatus;

const STATUS_LABELS: Record<PromoStatus, string> = {
    active: "Active",
    paused: "En pause",
    expired: "Expirée",
};

function formatDateShort(dateStr: string | null) {
    if (!dateStr) return "—";
    return new Intl.DateTimeFormat("fr-FR", {
        day: "2-digit",
        month: "short",
        year: "2-digit",
    }).format(new Date(dateStr));
}

function formatUsd(value: number) {
    return new Intl.NumberFormat("fr-FR", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 2,
    }).format(value || 0);
}

function daysUntil(dateStr: string | null): number | null {
    if (!dateStr) return null;
    const end = new Date(dateStr);
    end.setHours(23, 59, 59, 999);
    const diffMs = end.getTime() - Date.now();
    return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

export default function PromosClient({
    initialPromos,
}: {
    initialPromos: PromoRecord[];
}) {
    const router = useRouter();
    const [isPending, startTransition] = useTransition();

    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
    const [openingId, setOpeningId] = useState<string | null>(null);

    const handleOpenPromo = (id: string) => {
        setOpeningId(id);
        startTransition(() => {
            router.push(`/marketing/promos/${id}`);
        });
    };

    const filteredPromos = useMemo(() => {
        const q = search.trim().toLowerCase();
        return initialPromos.filter((p) => {
            if (statusFilter !== "all" && p.status !== statusFilter) return false;
            if (!q) return true;
            const matchName = p.promo_name.toLowerCase().includes(q);
            const matchHs =
                p.hs_codes.some((c) => c.toLowerCase().includes(q)) ||
                p.items.some((it) => it.hs_code.toLowerCase().includes(q));
            return matchName || matchHs;
        });
    }, [initialPromos, search, statusFilter]);

    const kpis = useMemo(() => {
        const active = initialPromos.filter((p) => p.status === "active");
        const totalInitialStock = active.reduce((s, p) => s + p.initial_stock, 0);
        const totalSoldStock = active.reduce((s, p) => s + p.sold_stock, 0);
        const totalRefs = active.reduce(
            (s, p) =>
                s + Math.max(p.items.length, p.hs_codes.length, p.product_ids.length),
            0
        );
        const alertsCount = active.filter((p) => {
            const rem = daysUntil(p.end_date);
            const expiringSoon = rem !== null && rem >= 0 && rem <= 3;
            const lowStock =
                p.initial_stock > 0 && p.sold_stock / p.initial_stock >= 0.85;
            return expiringSoon || lowStock;
        }).length;

        return {
            activeCount: active.length,
            totalInitialStock,
            totalSoldStock,
            totalRefs,
            alertsCount,
        };
    }, [initialPromos]);

    const handleRefresh = async () => {
        startTransition(() => {
            router.refresh();
        });
        toast.success("Promotions actualisées");
    };

    const handleToggleStatus = async (promo: PromoRecord) => {
        const nextStatus: PromoStatus =
            promo.status === "active" ? "paused" : "active";
        const res = await updatePromoStatusAction(promo.id, nextStatus);
        if (!res.ok) {
            toast.error(res.error);
            return;
        }
        toast.success(
            nextStatus === "active" ? "Promotion activée" : "Promotion mise en pause"
        );
        startTransition(() => {
            router.refresh();
        });
    };

    const handleDelete = async (promo: PromoRecord) => {
        const confirmed = window.confirm(
            `Supprimer définitivement la promotion "${promo.promo_name}" et tous ses articles ?`
        );
        if (!confirmed) return;

        const res = await deletePromoAction(promo.id);
        if (!res.ok) {
            toast.error(res.error);
            return;
        }
        toast.success("Promotion supprimée");
        startTransition(() => {
            router.refresh();
        });
    };

    const handleExport = (promo: PromoRecord) => {
        const count = Math.max(promo.items.length, promo.hs_codes.length);
        if (count === 0) {
            toast.error("Aucun code HS dans cette promotion.");
            return;
        }
        window.location.href = `/api/marketing/promos/${promo.id}/export`;
    };

    return (
        <div>
            <ReportPageHeader
                title="Gestion des Promotions"
                subtitle="Suivi des campagnes promotionnelles, prix par HS Code et exports Odoo"
                badge={{ label: "Live", tone: "emerald" }}
                onRefresh={handleRefresh}
                extraActions={
                    <Button
                        size="sm"
                        onClick={() => router.push("/marketing/promos/new")}
                        className="h-7 px-2.5 text-[11px] gap-1.5 bg-indigo-600 hover:bg-indigo-700"
                    >
                        <Plus className="w-3.5 h-3.5" /> Nouvelle Promo
                    </Button>
                }
            />

            <div className="p-4 sm:p-5 space-y-4">
                {/* KPIs */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <CeoKpiCard
                        label="Promos Actives"
                        value={String(kpis.activeCount)}
                        subtitle={`${initialPromos.length} campagne(s) au total`}
                        icon={<Tag className="w-3.5 h-3.5" />}
                        iconColor="text-indigo-600 dark:text-indigo-400"
                        iconBg="bg-indigo-50 dark:bg-indigo-950/50"
                    />
                    <CeoKpiCard
                        label="Stock Promo Total"
                        value={kpis.totalInitialStock.toLocaleString("fr-FR")}
                        subtitle="Initial prévu (actives)"
                        icon={<Package className="w-3.5 h-3.5" />}
                        iconColor="text-sky-600 dark:text-sky-400"
                        iconBg="bg-sky-50 dark:bg-sky-950/50"
                    />
                    <CeoKpiCard
                        label="Codes HS Ciblés"
                        value={`${kpis.totalRefs} réf.`}
                        subtitle={
                            kpis.totalSoldStock > 0
                                ? `${kpis.totalSoldStock.toLocaleString("fr-FR")} unités vendues`
                                : "Articles en campagne active"
                        }
                        icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                        iconColor="text-emerald-600 dark:text-emerald-400"
                        iconBg="bg-emerald-50 dark:bg-emerald-950/50"
                    />
                    <CeoKpiCard
                        label="Alertes Promo"
                        value={String(kpis.alertsCount)}
                        subtitle="Fin ≤ 3j ou stock ≥ 85%"
                        icon={<AlertTriangle className="w-3.5 h-3.5" />}
                        iconColor="text-rose-600 dark:text-rose-400"
                        iconBg="bg-rose-50 dark:bg-rose-950/50"
                    />
                </div>

                {/* Liste des promotions */}
                <ReportSection index={1} title="Campagnes promotionnelles">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-3">
                        <div className="relative w-full sm:w-72">
                            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Rechercher par nom ou HS Code..."
                                className="h-7 w-full rounded-md border border-border bg-card pl-8 pr-3 text-[11px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                            />
                        </div>

                        <div className="flex items-center gap-1 flex-wrap">
                            {(["all", "active", "paused", "expired"] as StatusFilter[]).map(
                                (st) => (
                                    <Button
                                        key={st}
                                        size="sm"
                                        variant={statusFilter === st ? "default" : "outline"}
                                        onClick={() => setStatusFilter(st)}
                                        className="h-7 px-2.5 text-[11px]"
                                    >
                                        {st === "all" ? "Toutes" : STATUS_LABELS[st]}
                                    </Button>
                                )
                            )}
                        </div>
                    </div>

                    <div className="rounded-lg border border-border/60 bg-card overflow-hidden shadow-2xs">
                        <Table className="text-[11px]">
                            <TableHeader className="bg-slate-900 text-white">
                                <TableRow className="hover:bg-slate-900 border-none">
                                    <TableHead className="py-2 px-3 text-white">
                                        Nom de la Promo
                                    </TableHead>
                                    <TableHead className="py-2 px-3 text-white">
                                        HS Codes / Prix
                                    </TableHead>
                                    <TableHead className="py-2 px-3 text-white">
                                        Stock Écoulé
                                    </TableHead>
                                    <TableHead className="py-2 px-3 text-white">Période</TableHead>
                                    <TableHead className="py-2 px-3 text-white">Statut</TableHead>
                                    <TableHead className="py-2 px-3 text-white text-right">
                                        Actions
                                    </TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredPromos.length === 0 ? (
                                    <TableRow>
                                        <TableCell
                                            colSpan={6}
                                            className="py-8 text-center text-muted-foreground"
                                        >
                                            Aucune promotion trouvée. Cliquez sur « Nouvelle Promo »
                                            pour en créer une.
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    filteredPromos.map((p) => {
                                        const pct =
                                            p.initial_stock > 0
                                                ? Math.min(
                                                    100,
                                                    Math.round((p.sold_stock / p.initial_stock) * 100)
                                                )
                                                : 0;
                                        const remDays = daysUntil(p.end_date);
                                        const expiringSoon =
                                            p.status === "active" &&
                                            remDays !== null &&
                                            remDays >= 0 &&
                                            remDays <= 3;

                                        const hsCount = Math.max(
                                            p.items.length,
                                            p.hs_codes.length
                                        );

                                        return (
                                            <TableRow key={p.id} className="hover:bg-muted/40">
                                                <TableCell className="py-2 px-3">
                                                    <button
                                                        type="button"
                                                        disabled={openingId === p.id}
                                                        onClick={() => handleOpenPromo(p.id)}
                                                        className="text-left font-semibold text-foreground hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors inline-flex items-center gap-1.5 disabled:opacity-70"
                                                    >
                                                        {p.promo_name}
                                                        {openingId === p.id && (
                                                            <Loader2 className="w-3 h-3 animate-spin text-indigo-600" />
                                                        )}
                                                    </button>
                                                    <div className="text-[10px] text-muted-foreground font-mono">
                                                        {hsCount} code(s) HS
                                                        {p.product_ids.length > 0
                                                            ? ` • ${p.product_ids.length} var. Odoo`
                                                            : ""}
                                                    </div>
                                                </TableCell>

                                                <TableCell className="py-2 px-3">
                                                    {p.items.length === 0 && p.hs_codes.length === 0 ? (
                                                        <span className="text-muted-foreground">
                                                            Aucun article
                                                        </span>
                                                    ) : (
                                                        <div className="flex flex-wrap items-center gap-1 max-w-[240px]">
                                                            {(p.items.length > 0
                                                                ? p.items.slice(0, 3).map((it) => (
                                                                    <span
                                                                        key={it.id}
                                                                        className="inline-flex items-center gap-1 rounded border border-border/70 bg-muted/50 px-1.5 py-0.5 font-mono text-[10px]"
                                                                    >
                                                                        {it.hs_code}
                                                                        {it.promo_price > 0 && (
                                                                            <span className="text-emerald-600 dark:text-emerald-400">
                                                                                {formatUsd(it.promo_price)}
                                                                            </span>
                                                                        )}
                                                                    </span>
                                                                ))
                                                                : p.hs_codes.slice(0, 3).map((code) => (
                                                                    <span
                                                                        key={code}
                                                                        className="inline-flex rounded border border-border/70 bg-muted/50 px-1.5 py-0.5 font-mono text-[10px]"
                                                                    >
                                                                        {code}
                                                                    </span>
                                                                )))}
                                                            {hsCount > 3 && (
                                                                <span className="text-[10px] text-muted-foreground">
                                                                    +{hsCount - 3}
                                                                </span>
                                                            )}
                                                        </div>
                                                    )}
                                                </TableCell>

                                                <TableCell className="py-2 px-3">
                                                    {p.initial_stock > 0 ? (
                                                        <div className="flex items-center gap-2">
                                                            <div className="h-1.5 w-20 bg-muted rounded-full overflow-hidden">
                                                                <div
                                                                    className={`h-full ${pct >= 85
                                                                        ? "bg-rose-500"
                                                                        : "bg-indigo-500"
                                                                        }`}
                                                                    style={{ width: `${pct}%` }}
                                                                />
                                                            </div>
                                                            <span className="font-mono text-[10px]">
                                                                {p.sold_stock}/{p.initial_stock}
                                                            </span>
                                                        </div>
                                                    ) : (
                                                        <span className="font-mono text-[10px] text-muted-foreground">
                                                            —
                                                        </span>
                                                    )}
                                                </TableCell>

                                                <TableCell className="py-2 px-3 font-mono text-[10px] text-muted-foreground">
                                                    <div>
                                                        {formatDateShort(p.start_date)} →{" "}
                                                        {p.end_date
                                                            ? formatDateShort(p.end_date)
                                                            : "Illimitée"}
                                                    </div>
                                                    {expiringSoon && (
                                                        <span className="text-rose-600 dark:text-rose-400 font-sans font-medium">
                                                            Expire dans {remDays}j
                                                        </span>
                                                    )}
                                                </TableCell>

                                                <TableCell className="py-2 px-3">
                                                    <Badge
                                                        variant={
                                                            p.status === "active"
                                                                ? "default"
                                                                : p.status === "paused"
                                                                    ? "secondary"
                                                                    : "outline"
                                                        }
                                                    >
                                                        {STATUS_LABELS[p.status]}
                                                    </Badge>
                                                </TableCell>

                                                <TableCell className="py-2 px-3 text-right">
                                                    <div className="inline-flex items-center justify-end gap-1">
                                                        {p.status !== "expired" && (
                                                            <Button
                                                                variant="ghost"
                                                                size="sm"
                                                                disabled={isPending}
                                                                onClick={() => handleToggleStatus(p)}
                                                                title={
                                                                    p.status === "active"
                                                                        ? "Mettre en pause"
                                                                        : "Activer"
                                                                }
                                                                className="h-6 w-6 p-0"
                                                            >
                                                                {p.status === "active" ? (
                                                                    <Pause className="w-3 h-3" />
                                                                ) : (
                                                                    <Play className="w-3 h-3" />
                                                                )}
                                                            </Button>
                                                        )}
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            onClick={() => handleExport(p)}
                                                            title="Exporter Excel Odoo"
                                                            className="h-6 w-6 p-0 text-emerald-600 hover:text-emerald-700"
                                                        >
                                                            <Download className="w-3 h-3" />
                                                        </Button>
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            disabled={openingId === p.id}
                                                            onClick={() => handleOpenPromo(p.id)}
                                                            className="h-6 px-2 text-[11px] gap-1"
                                                        >
                                                            {openingId === p.id ? (
                                                                <>
                                                                    <Loader2 className="w-3 h-3 animate-spin" /> Chargement...
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <ExternalLink className="w-3 h-3" /> Ouvrir
                                                                </>
                                                            )}
                                                        </Button>
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            onClick={() => router.push(`/marketing/promos/${p.id}/results`)}
                                                            title="Voir les résultats de vente"
                                                            className="h-6 px-2 text-[11px] gap-1 text-indigo-600"
                                                        >
                                                            <BarChart3 className="w-3 h-3" /> Résultats
                                                        </Button>
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            disabled={isPending}
                                                            onClick={() => handleDelete(p)}
                                                            className="h-6 w-6 p-0 text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                                                            title="Supprimer"
                                                        >
                                                            <Trash2 className="w-3 h-3" />
                                                        </Button>
                                                    </div>
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })
                                )}
                            </TableBody>
                        </Table>
                    </div>
                </ReportSection>
            </div>
        </div>
    );
}