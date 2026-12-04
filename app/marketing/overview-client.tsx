"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
    ArrowUpRight,
    CalendarDays,
    Coins,
    Megaphone,
    Percent,
    Plus,
    Target,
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

export type OverviewPromo = {
    id: string;
    promo_name: string;
    discount_percent: number;
    initial_stock: number | null;
    refs_count: number;
    status: "active" | "paused" | "expired";
    start_date: string | null;
    end_date: string | null;
};

export type OverviewCalendarItem = {
    id: string;
    title: string;
    platform: "facebook" | "whatsapp" | "instagram" | "organic";
    task_type: "boost" | "campaign" | "publication";
    status: "draft" | "scheduled" | "published" | "cancelled";
    scheduled_at: string;
    budget: number;
};

export type OverviewLoyaltyTx = {
    id: string;
    order_name: string;
    partner_name: string | null;
    pos_name: string | null;
    amount: number;
    points_earned: number;
    sent_at: string;
};

export type OverviewSegmentBudget = {
    segment: "Femme" | "Enfant" | "Beauty" | "Autres";
    target_amount: number;
};

export interface MarketingOverviewData {
    monthLabel: string;
    kpis: {
        activePromosCount: number;
        pausedPromosCount: number;
        totalPromoRefs: number;
        totalBudget: number;
        activeCampaignsCount: number;
        scheduledCount: number;
        publishedCount: number;
        loyaltyCustomersCount: number;
        loyaltyRevenue30d: number;
        loyaltyPoints30d: number;
    };
    upcomingCalendar: OverviewCalendarItem[];
    promos: OverviewPromo[];
    segmentBudgets: OverviewSegmentBudget[];
    recentLoyaltyTx: OverviewLoyaltyTx[];
}

function formatUsd(value: number) {
    return new Intl.NumberFormat("fr-FR", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 0,
    }).format(value || 0);
}

function formatShortDate(iso: string | null) {
    if (!iso) return "—";
    return new Intl.DateTimeFormat("fr-FR", {
        day: "2-digit",
        month: "short",
    }).format(new Date(iso));
}

function formatDateTime(iso: string) {
    return new Intl.DateTimeFormat("fr-FR", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
    }).format(new Date(iso));
}

const TASK_TYPE_LABELS: Record<string, string> = {
    boost: "Boost",
    campaign: "Campagne",
    publication: "Publication",
};

export default function OverviewClient({ data }: { data: MarketingOverviewData }) {
    const router = useRouter();
    const [isPending, startTransition] = useTransition();

    const { kpis, upcomingCalendar, promos, segmentBudgets, recentLoyaltyTx, monthLabel } = data;
    const totalMonthlyTarget = segmentBudgets.reduce((sum, s) => sum + s.target_amount, 0);

    const handleRefresh = async () => {
        startTransition(() => {
            router.refresh();
        });
        toast.success("Données marketing actualisées");
    };

    return (
        <div>
            <ReportPageHeader
                title="Vue d'ensemble Marketing"
                subtitle={`Pilotage global : promotions, campagnes, calendrier et fidélité • ${monthLabel}`}
                badge={{ label: "Live", tone: "emerald" }}
                onRefresh={handleRefresh}
                extraActions={
                    <div className="flex items-center gap-2">
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => router.push("/marketing/calendar")}
                            className="h-7 px-2.5 text-[11px] gap-1.5"
                        >
                            <CalendarDays className="w-3.5 h-3.5" /> Calendrier
                        </Button>
                        <Button
                            size="sm"
                            onClick={() => router.push("/marketing/promos")}
                            className="h-7 px-2.5 text-[11px] gap-1.5 bg-indigo-600 hover:bg-indigo-700"
                        >
                            <Plus className="w-3.5 h-3.5" /> Nouvelle Promo
                        </Button>
                    </div>
                }
            />

            <div className="p-4 sm:p-5 space-y-4">
                {/* KPIs */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <CeoKpiCard
                        href="/marketing/promos"
                        label="Promos Actives"
                        value={String(kpis.activePromosCount)}
                        subtitle={`${kpis.totalPromoRefs} réf. • ${kpis.pausedPromosCount} en pause`}
                        icon={<Percent className="w-3.5 h-3.5" />}
                        iconColor="text-indigo-600 dark:text-indigo-400"
                        iconBg="bg-indigo-50 dark:bg-indigo-950/50"
                    />
                    <CeoKpiCard
                        href="/marketing/roi"
                        label="Budget Engagé"
                        value={formatUsd(kpis.totalBudget)}
                        subtitle={`${kpis.activeCampaignsCount} campagne(s) active(s)`}
                        icon={<Megaphone className="w-3.5 h-3.5" />}
                        iconColor="text-sky-600 dark:text-sky-400"
                        iconBg="bg-sky-50 dark:bg-sky-950/50"
                    />
                    <CeoKpiCard
                        href="/marketing/calendar"
                        label="Calendrier du Mois"
                        value={`${kpis.scheduledCount} à venir`}
                        subtitle={`${kpis.publishedCount} publiée(s) ce mois`}
                        icon={<CalendarDays className="w-3.5 h-3.5" />}
                        iconColor="text-violet-600 dark:text-violet-400"
                        iconBg="bg-violet-50 dark:bg-violet-950/50"
                    />
                    <CeoKpiCard
                        href="/marketing/loyalty"
                        label="Fidélité WhatsApp"
                        value={kpis.loyaltyCustomersCount.toLocaleString("fr-FR")}
                        subtitle={`${formatUsd(kpis.loyaltyRevenue30d)} (30j) • +${kpis.loyaltyPoints30d} pts`}
                        icon={<Coins className="w-3.5 h-3.5" />}
                        iconColor="text-emerald-600 dark:text-emerald-400"
                        iconBg="bg-emerald-50 dark:bg-emerald-950/50"
                    />
                </div>

                {/* Section 1 : Prochaines échéances */}
                <ReportSection index={1} title="Prochaines échéances du calendrier">
                    <div className="rounded-lg border border-border/60 bg-card overflow-hidden shadow-2xs">
                        <Table className="text-[11px]">
                            <TableHeader className="bg-slate-900 text-white">
                                <TableRow className="hover:bg-slate-900 border-none">
                                    <TableHead className="py-2 px-3 text-white">Action</TableHead>
                                    <TableHead className="py-2 px-3 text-white">Plateforme</TableHead>
                                    <TableHead className="py-2 px-3 text-white">Type</TableHead>
                                    <TableHead className="py-2 px-3 text-white">Date prévue</TableHead>
                                    <TableHead className="py-2 px-3 text-white">Budget</TableHead>
                                    <TableHead className="py-2 px-3 text-white">Statut</TableHead>
                                    <TableHead className="py-2 px-3 text-white text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {upcomingCalendar.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={7} className="py-6 text-center text-muted-foreground">
                                            Aucune échéance planifiée à venir.
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    upcomingCalendar.map((item) => (
                                        <TableRow key={item.id} className="hover:bg-muted/40">
                                            <TableCell className="py-2 px-3 font-semibold">{item.title}</TableCell>
                                            <TableCell className="py-2 px-3 capitalize">{item.platform}</TableCell>
                                            <TableCell className="py-2 px-3 text-muted-foreground">
                                                {TASK_TYPE_LABELS[item.task_type] ?? item.task_type}
                                            </TableCell>
                                            <TableCell className="py-2 px-3 font-mono text-[10px]">
                                                {formatDateTime(item.scheduled_at)}
                                            </TableCell>
                                            <TableCell className="py-2 px-3 font-mono">
                                                {item.budget > 0 ? formatUsd(item.budget) : "—"}
                                            </TableCell>
                                            <TableCell className="py-2 px-3">
                                                <Badge variant={item.status === "scheduled" ? "default" : "secondary"}>
                                                    {item.status === "scheduled" ? "Planifié" : "Brouillon"}
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="py-2 px-3 text-right">
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    disabled={isPending}
                                                    onClick={() => router.push("/marketing/calendar")}
                                                    className="h-6 px-2 text-[11px] gap-1"
                                                >
                                                    Ouvrir <ArrowUpRight className="w-3 h-3" />
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    ))
                                )}
                            </TableBody>
                        </Table>
                    </div>
                </ReportSection>

                {/* Section 2 : Promotions en cours */}
                <ReportSection index={2} title="Promotions en cours">
                    <div className="rounded-lg border border-border/60 bg-card overflow-hidden shadow-2xs">
                        <Table className="text-[11px]">
                            <TableHeader className="bg-slate-900 text-white">
                                <TableRow className="hover:bg-slate-900 border-none">
                                    <TableHead className="py-2 px-3 text-white">Nom de la Promo</TableHead>
                                    <TableHead className="py-2 px-3 text-white">Remise</TableHead>
                                    <TableHead className="py-2 px-3 text-white">Références</TableHead>
                                    <TableHead className="py-2 px-3 text-white">Période</TableHead>
                                    <TableHead className="py-2 px-3 text-white">Statut</TableHead>
                                    <TableHead className="py-2 px-3 text-white text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {promos.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={6} className="py-6 text-center text-muted-foreground">
                                            Aucune promotion active ou en pause.
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    promos.map((p) => (
                                        <TableRow key={p.id} className="hover:bg-muted/40">
                                            <TableCell className="py-2 px-3 font-semibold">{p.promo_name}</TableCell>
                                            <TableCell className="py-2 px-3 font-mono">-{p.discount_percent}%</TableCell>
                                            <TableCell className="py-2 px-3 font-mono text-[10px]">
                                                {p.refs_count} art.
                                                {p.initial_stock ? ` • stock init. ${p.initial_stock}` : ""}
                                            </TableCell>
                                            <TableCell className="py-2 px-3 font-mono text-[10px] text-muted-foreground">
                                                {formatShortDate(p.start_date)} → {formatShortDate(p.end_date)}
                                            </TableCell>
                                            <TableCell className="py-2 px-3">
                                                <Badge variant={p.status === "active" ? "default" : "secondary"}>
                                                    {p.status}
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="py-2 px-3 text-right">
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={() => router.push("/marketing/promos")}
                                                    className="h-6 px-2 text-[11px]"
                                                >
                                                    Gérer
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    ))
                                )}
                            </TableBody>
                        </Table>
                    </div>
                </ReportSection>

                {/* Section 3 & 4 : Objectifs CA + Fidélité récente */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <ReportSection index={3} title="Objectifs CA du mois par segment">
                        <div className="rounded-lg border border-border/60 bg-card overflow-hidden shadow-2xs">
                            <Table className="text-[11px]">
                                <TableHeader className="bg-slate-900 text-white">
                                    <TableRow className="hover:bg-slate-900 border-none">
                                        <TableHead className="py-2 px-3 text-white">Segment</TableHead>
                                        <TableHead className="py-2 px-3 text-white">Part</TableHead>
                                        <TableHead className="py-2 px-3 text-white text-right">Objectif</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {totalMonthlyTarget === 0 ? (
                                        <TableRow>
                                            <TableCell colSpan={3} className="py-6 text-center text-muted-foreground">
                                                Aucun objectif configuré pour ce mois.
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        <>
                                            {segmentBudgets.map((row) => {
                                                const pct = Math.round((row.target_amount / totalMonthlyTarget) * 100);
                                                return (
                                                    <TableRow key={row.segment} className="hover:bg-muted/40">
                                                        <TableCell className="py-2 px-3 font-semibold">
                                                            <span className="inline-flex items-center gap-1.5">
                                                                <Target className="w-3 h-3 text-indigo-500" />
                                                                {row.segment}
                                                            </span>
                                                        </TableCell>
                                                        <TableCell className="py-2 px-3">
                                                            <div className="flex items-center gap-2">
                                                                <div className="h-1.5 w-24 bg-muted rounded-full overflow-hidden">
                                                                    <div
                                                                        className="h-full bg-indigo-500"
                                                                        style={{ width: `${pct}%` }}
                                                                    />
                                                                </div>
                                                                <span className="font-mono text-[10px]">{pct}%</span>
                                                            </div>
                                                        </TableCell>
                                                        <TableCell className="py-2 px-3 text-right font-mono font-semibold">
                                                            {formatUsd(row.target_amount)}
                                                        </TableCell>
                                                    </TableRow>
                                                );
                                            })}
                                            <TableRow className="bg-muted/30 font-semibold">
                                                <TableCell className="py-2 px-3">Total</TableCell>
                                                <TableCell className="py-2 px-3 font-mono text-[10px]">100%</TableCell>
                                                <TableCell className="py-2 px-3 text-right font-mono">
                                                    {formatUsd(totalMonthlyTarget)}
                                                </TableCell>
                                            </TableRow>
                                        </>
                                    )}
                                </TableBody>
                            </Table>
                        </div>
                    </ReportSection>

                    <ReportSection index={4} title="Dernières transactions fidélité">
                        <div className="rounded-lg border border-border/60 bg-card overflow-hidden shadow-2xs">
                            <Table className="text-[11px]">
                                <TableHeader className="bg-slate-900 text-white">
                                    <TableRow className="hover:bg-slate-900 border-none">
                                        <TableHead className="py-2 px-3 text-white">Client / Ticket</TableHead>
                                        <TableHead className="py-2 px-3 text-white">POS</TableHead>
                                        <TableHead className="py-2 px-3 text-white text-right">Montant</TableHead>
                                        <TableHead className="py-2 px-3 text-white text-right">Points</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {recentLoyaltyTx.length === 0 ? (
                                        <TableRow>
                                            <TableCell colSpan={4} className="py-6 text-center text-muted-foreground">
                                                Aucune transaction fidélité récente.
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        recentLoyaltyTx.map((tx) => (
                                            <TableRow key={tx.id} className="hover:bg-muted/40">
                                                <TableCell className="py-2 px-3">
                                                    <div className="font-semibold truncate max-w-[160px]">
                                                        {tx.partner_name || "Client POS"}
                                                    </div>
                                                    <div className="text-[10px] text-muted-foreground font-mono">
                                                        {tx.order_name} • {formatDateTime(tx.sent_at)}
                                                    </div>
                                                </TableCell>
                                                <TableCell className="py-2 px-3 text-muted-foreground">
                                                    {tx.pos_name || "—"}
                                                </TableCell>
                                                <TableCell className="py-2 px-3 text-right font-mono">
                                                    {formatUsd(tx.amount)}
                                                </TableCell>
                                                <TableCell className="py-2 px-3 text-right font-mono font-semibold text-emerald-600">
                                                    +{tx.points_earned}
                                                </TableCell>
                                            </TableRow>
                                        ))
                                    )}
                                </TableBody>
                            </Table>
                        </div>
                    </ReportSection>
                </div>
            </div>
        </div>
    );
}