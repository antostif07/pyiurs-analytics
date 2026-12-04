"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, Calendar, Plus } from "lucide-react";
import ReportPageHeader from "@/components/new-ui/layout/report-page-header";
import { ReportSection } from "@/components/new-ui/layout/report-section";
import { Button } from "@/components/ui/button";
import { createPromoCampaignAction } from "../actions";

export default function NewPromoClient() {
    const router = useRouter();
    const [promoName, setPromoName] = useState("");
    const [startDate, setStartDate] = useState(
        new Date().toISOString().slice(0, 10)
    );
    const [endDate, setEndDate] = useState("");
    const [submitting, setSubmitting] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);

        const res = await createPromoCampaignAction({
            promo_name: promoName,
            start_date: startDate,
            end_date: endDate || null,
        });

        setSubmitting(false);

        if (!res.ok || !res.data?.id) {
            toast.error(res.ok ? "Erreur création" : res.error);
            return;
        }

        toast.success("Campagne promotionnelle créée");
        router.push(`/marketing/promos/${res.data.id}`);
    };

    return (
        <div>
            <ReportPageHeader
                title="Nouvelle Promotion"
                subtitle="Créez la campagne puis sélectionnez les codes HS à inclure"
                extraActions={
                    <Button
                        size="sm"
                        variant="outline"
                        onClick={() => router.push("/marketing/promos")}
                        className="h-7 px-2.5 text-[11px] gap-1.5"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" /> Retour
                    </Button>
                }
            />

            <div className="p-4 sm:p-5 max-w-2xl">
                <ReportSection index={1} title="Informations de la campagne">
                    <form
                        onSubmit={handleSubmit}
                        className="rounded-lg border border-border/60 bg-card p-4 space-y-4 shadow-2xs text-xs"
                    >
                        <div>
                            <label className="block text-[11px] font-semibold text-foreground mb-1">
                                Nom de la campagne / promotion *
                            </label>
                            <input
                                required
                                type="text"
                                value={promoName}
                                onChange={(e) => setPromoName(e.target.value)}
                                placeholder="Ex: Liquidation Fin d'Année Femme"
                                className="h-8 w-full rounded-md border border-border bg-background px-3 text-xs focus:outline-none focus:ring-1 focus:ring-ring"
                            />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className="block text-[11px] font-semibold text-foreground mb-1">
                                    <span className="inline-flex items-center gap-1">
                                        <Calendar className="w-3 h-3 text-muted-foreground" />
                                        Date de début *
                                    </span>
                                </label>
                                <input
                                    required
                                    type="date"
                                    value={startDate}
                                    onChange={(e) => setStartDate(e.target.value)}
                                    className="h-8 w-full rounded-md border border-border bg-background px-2.5 text-xs font-mono focus:outline-none focus:ring-1 focus:ring-ring"
                                />
                            </div>

                            <div>
                                <label className="block text-[11px] font-semibold text-foreground mb-1">
                                    <span className="inline-flex items-center gap-1">
                                        <Calendar className="w-3 h-3 text-muted-foreground" />
                                        Date de fin (optionnelle)
                                    </span>
                                </label>
                                <input
                                    type="date"
                                    value={endDate}
                                    onChange={(e) => setEndDate(e.target.value)}
                                    className="h-8 w-full rounded-md border border-border bg-background px-2.5 text-xs font-mono focus:outline-none focus:ring-1 focus:ring-ring"
                                />
                            </div>
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/60">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => router.push("/marketing/promos")}
                                className="h-7 px-3 text-[11px]"
                            >
                                Annuler
                            </Button>
                            <Button
                                type="submit"
                                size="sm"
                                disabled={submitting}
                                className="h-7 px-3 text-[11px] gap-1.5 bg-indigo-600 hover:bg-indigo-700"
                            >
                                <Plus className="w-3.5 h-3.5" />
                                {submitting ? "Création..." : "Créer et choisir les articles"}
                            </Button>
                        </div>
                    </form>
                </ReportSection>
            </div>
        </div>
    );
}