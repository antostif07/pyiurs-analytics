"use client";

import { useState } from "react";
import { DollarSign, Plus } from "lucide-react";
import ReportPageHeader from "@/components/new-ui/layout/report-page-header";
import { ReportSection } from "@/components/new-ui/layout/report-section";
import CeoKpiCard from "@/app/ceo-report/_components/ceo-kpi-card";
import { Button } from "@/components/ui/button";
import type { TrackedAccount } from "./_lib/server/account-service";
import type { PurchaseIntention } from "./_lib/types";
import type { SettlementPoOption } from "./_lib/server/purchase-orders-service";
import IntentionsTable from "./_components/intentions-table";
import NewIntentionDialog from "./_components/new-intention-dialog";
import IntentionActionDialog from "./_components/intention-action-dialog";

const fmt = (n: number) =>
    n.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

type ActionType = "validate" | "confirm";

interface Props {
    initialAccounts: TrackedAccount[];
    initialIntentions: PurchaseIntention[];
    purchaseOrders: SettlementPoOption[];
}

export default function PurchaseSettlementClient({
    initialAccounts,
    initialIntentions,
    purchaseOrders,
}: Props) {
    const [createOpen, setCreateOpen] = useState(false);
    const [actionState, setActionState] = useState<{
        intention: PurchaseIntention | null;
        action: ActionType | null;
    }>({ intention: null, action: null });

    return (
        <div className="space-y-4">
            <ReportPageHeader
                title="Rapprochement Achats & Apurement à Zéro"
                subtitle="Comptes de trésorerie Odoo et intentions de commandes fournisseurs"
                extraActions={
                    <Button
                        size="sm"
                        onClick={() => setCreateOpen(true)}
                        className="h-7 px-2.5 text-[11px] gap-1.5 bg-sky-600 hover:bg-sky-700"
                    >
                        <Plus className="w-3.5 h-3.5" />
                        Nouvelle intention
                    </Button>
                }
            />

            <div className="p-4 sm:p-5 space-y-4">
                {initialAccounts.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                        {initialAccounts.map((acc) => (
                            <CeoKpiCard
                                key={acc.id}
                                label={`${acc.code} · ${acc.name}`}
                                value={`${fmt(acc.balance)} $`}
                                subtitle={`Compte Odoo #${acc.id}`}
                                icon={<DollarSign className="w-3.5 h-3.5" />}
                                iconColor={acc.balance >= 0 ? "text-emerald-600" : "text-rose-600"}
                                iconBg={
                                    acc.balance >= 0
                                        ? "bg-emerald-50 dark:bg-emerald-950/40"
                                        : "bg-rose-50 dark:bg-rose-950/40"
                                }
                            />
                        ))}
                    </div>
                )}

                <ReportSection index={1} title="Intentions de commandes achats">
                    <IntentionsTable
                        data={initialIntentions}
                        onAction={(intention, action) =>
                            setActionState({ intention, action })
                        }
                    />
                </ReportSection>
            </div>

            <NewIntentionDialog
                open={createOpen}
                onOpenChange={setCreateOpen}
                accounts={initialAccounts}
                purchaseOrders={purchaseOrders}
            />

            <IntentionActionDialog
                intention={actionState.intention}
                action={actionState.action}
                onClose={() => setActionState({ intention: null, action: null })}
            />
        </div>
    );
}