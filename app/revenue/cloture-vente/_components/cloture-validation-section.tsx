"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Camera, CheckCircle2, FileImage, Loader2, MessageSquare, ShieldCheck, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import type { DailyClosingReport } from "../_lib/types";

export default function ClotureValidationSection({
    report,
}: {
    report: DailyClosingReport;
}) {
    const [closurePhotoFile, setClosurePhotoFile] = useState<File | null>(null);
    const [closurePhotoPreview, setClosurePhotoPreview] = useState<string | null>(null);
    const [notes, setNotes] = useState("");
    const [submitting, setSubmitting] = useState(false);

    // Justifications pour les ventes sans code détectées dans les ventes du jour
    // On filtre les ventes dont le nom du produit ou la référence évoque un produit sans code
    const noCodeSales = report.sales.filter((s) => {
        const ref = s.name.toLowerCase();
        const partner = s.partnerName.toLowerCase();
        return ref.includes("sans code") || ref.includes("scbty") || ref.includes("scvf142");
    });

    const [justifications, setJustifications] = useState<Record<number, { text: string; file?: File }>>({});

    const handleClosurePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            setClosurePhotoFile(file);
            setClosurePhotoPreview(URL.createObjectURL(file));
        }
    };

    const handleValidateManager = async () => {
        if (!closurePhotoFile) {
            toast.error("La photo physique de la clôture est obligatoire pour valider.");
            return;
        }

        // Vérifier si toutes les ventes sans code ont une justification textuelle
        for (const sale of noCodeSales) {
            if (!justifications[sale.id]?.text?.trim()) {
                toast.error(`Veuillez saisir la référence (Code FH) et le justificatif pour la vente sans code #${sale.name}`);
                return;
            }
        }

        setSubmitting(true);
        try {
            // 1. Uploader la photo de clôture sur votre hébergement (ou Storage FTP / Supabase)
            const fd = new FormData();
            fd.append("file", closurePhotoFile);
            const uploadRes = await fetch(`/api/controls/stock-po/transfer-slip`, { // ou route d'upload dédiée
                method: "POST",
                body: fd,
            });
            // Pour l'exemple, simulons l'URL de la photo uploadée
            const photoUrl = closurePhotoPreview || "https://images.bybkm.fr/cloture-recue.jpg";

            // 2. Formater les justifications sans code
            const formattedJustifications = noCodeSales.map((s) => ({
                saleId: s.id,
                saleRef: s.name,
                amount: s.amountTotal,
                text: justifications[s.id]?.text || "",
            }));

            // 3. Appel API de validation manager + WhatsApp
            const res = await fetch("/api/revenue/cloture-vente/validate-manager", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    shopId: report.shop,
                    date: report.date,
                    closurePhotoUrl: photoUrl,
                    notes,
                    noCodeJustifications: formattedJustifications,
                }),
            });

            const data = await res.json();
            if (!res.ok) throw new Error(data.error);

            toast.success("Clôture validée par le manager ! Notification WhatsApp envoyée.");
        } catch (e: any) {
            toast.error(e.message || "Échec de la validation de clôture");
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="rounded-xl border border-border/60 bg-card p-5 space-y-5 shadow-2xs">
            <div className="flex items-center justify-between border-b border-border/60 pb-3">
                <div className="flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                    <h3 className="text-sm font-bold text-foreground">
                        Validation de Clôture &amp; Audit Ventes Sans Code
                    </h3>
                </div>
                <Badge variant="outline" className="text-xs font-mono">
                    {noCodeSales.length} vente(s) sans code détectée(s) aujourd&apos;hui
                </Badge>
            </div>

            {/* SECTION 1 : Ventes sans code et audit obligatoire */}
            {noCodeSales.length > 0 && (
                <div className="space-y-3">
                    <h4 className="text-xs font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                        <MessageSquare className="w-3.5 h-3.5" />
                        Justificatifs obligatoires pour les ventes sans code (Code FH + Notes)
                    </h4>
                    <div className="space-y-2.5">
                        {noCodeSales.map((sale) => (
                            <div key={sale.id} className="rounded-lg border border-amber-300/60 bg-amber-50/40 dark:bg-amber-950/20 p-3 space-y-2">
                                <div className="flex justify-between items-center text-xs">
                                    <span className="font-mono font-bold text-foreground">
                                        {sale.name} — {sale.partnerName}
                                    </span>
                                    <span className="font-mono font-bold text-rose-600">
                                        {sale.amountTotal} $
                                    </span>
                                </div>
                                <Textarea
                                    placeholder="Saisir la référence (Code FH) et le motif de la vente sans code..."
                                    value={justifications[sale.id]?.text || ""}
                                    onChange={(e) =>
                                        setJustifications((prev) => ({
                                            ...prev,
                                            [sale.id]: { ...prev[sale.id], text: e.target.value },
                                        }))
                                    }
                                    className="text-xs bg-background min-h-[50px]"
                                />
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* SECTION 2 : Photo physique de la clôture */}
            <div className="space-y-2">
                <h4 className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <Camera className="w-3.5 h-3.5 text-sky-600" />
                    Photo physique de la clôture (Reçu / Billeterie / Écran caisse) *
                </h4>
                <div className="flex flex-col sm:flex-row items-center gap-4">
                    <label className="w-full sm:w-auto border-2 border-dashed border-border rounded-xl p-4 text-center cursor-pointer hover:bg-accent/30 transition-colors flex flex-col items-center justify-center min-h-[100px] flex-1">
                        <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={handleClosurePhotoChange}
                        />
                        {closurePhotoPreview ? (
                            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-600">
                                <CheckCircle2 className="w-4 h-4" />
                                Photo chargée avec succès
                            </div>
                        ) : (
                            <div className="space-y-1">
                                <Upload className="w-5 h-5 text-muted-foreground mx-auto" />
                                <span className="text-xs font-medium text-foreground">Cliquez pour charger la photo de clôture</span>
                            </div>
                        )}
                    </label>

                    {closurePhotoPreview && (
                        <div className="relative w-24 h-24 rounded-lg overflow-hidden border border-border shadow-xs shrink-0">
                            <img src={closurePhotoPreview} alt="Clôture" className="w-full h-full object-cover" />
                        </div>
                    )}
                </div>
            </div>

            {/* Observations globales */}
            <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Observations générales du Manager</label>
                <Textarea
                    placeholder="Remarques éventuelles sur la caisse, écarts constatés..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="text-xs"
                    rows={2}
                />
            </div>

            {/* Bouton Soumission + Envoi WhatsApp */}
            <div className="flex justify-end pt-2">
                <Button
                    size="sm"
                    disabled={submitting}
                    onClick={handleValidateManager}
                    className="h-9 px-4 text-xs gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-md"
                >
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                    Valider la Clôture &amp; Notifier le Contrôle (WhatsApp)
                </Button>
            </div>
        </div>
    );
}