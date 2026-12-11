"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
    Loader2, CheckCircle2, ShieldCheck, AlertTriangle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import type { PurchaseIntention } from "../_lib/types";

interface Props {
    intention: PurchaseIntention | null;
    action: "validate" | "confirm" | null;
    onClose: () => void;
}

export default function IntentionActionDialog({ intention, action, onClose }: Props) {
    const router = useRouter();
    const [submitting, setSubmitting] = useState(false);
    const [invoiceReference, setInvoiceReference] = useState("");
    const [forceMismatch, setForceMismatch] = useState(false);

    useEffect(() => {
        if (intention) {
            setInvoiceReference(intention.invoiceReference ?? "");
            setForceMismatch(false);
        }
    }, [intention]);

    if (!intention || !action) return null;

    const isValidate = action === "validate";
    const label = isValidate ? "Valider l'intention" : "Confirmer l'intention";
    const Icon = isValidate ? CheckCircle2 : ShieldCheck;
    const color = isValidate
        ? "bg-amber-600 hover:bg-amber-700"
        : "bg-emerald-600 hover:bg-emerald-700";

    const poRef = intention.poInvoiceReference;
    const manual = invoiceReference.trim();
    const mismatch =
        !!poRef && !!manual &&
        manual.toLowerCase() !== poRef.trim().toLowerCase();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!manual) {
            toast.error("La référence facture est obligatoire.");
            return;
        }
        if (mismatch && !forceMismatch) {
            toast.error("Les références diffèrent. Cochez la case pour forcer.");
            return;
        }
        setSubmitting(true);
        try {
            const res = await fetch(
                `/api/controls/purchase-settlement/intentions/${intention.id}`,
                {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        action,
                        invoiceReference: manual,
                    }),
                },
            );
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            toast.success(isValidate ? "Intention validée" : "Intention confirmée");
            onClose();
            router.refresh();
        } catch (e: any) {
            toast.error(e.message);
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Dialog open onOpenChange={(v) => !v && onClose()}>
            <DialogContent className="max-w-md rounded-xl p-5">
                <DialogHeader>
                    <DialogTitle className="text-sm font-bold flex items-center gap-2">
                        <Icon className="w-4 h-4" />
                        {label}
                    </DialogTitle>
                </DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-3 pt-2">
                    <div className="rounded-md bg-muted/40 p-2.5 text-[11px] space-y-1">
                        <div className="flex justify-between">
                            <span className="text-muted-foreground">Fournisseur</span>
                            <span className="font-medium">
                                {intention.supplierName} #{intention.supplierId}
                            </span>
                        </div>
                        <div className="flex justify-between">
                            <span className="text-muted-foreground">PO</span>
                            <span className="font-mono text-sky-600">
                                {intention.purchaseOrderName || "—"}
                            </span>
                        </div>
                        <div className="flex justify-between">
                            <span className="text-muted-foreground">Montant</span>
                            <span className="font-mono font-bold">
                                {intention.totalExpected.toLocaleString("fr-FR", {
                                    minimumFractionDigits: 2,
                                })}{" "}
                                $
                            </span>
                        </div>
                        {poRef && (
                            <div className="flex justify-between pt-1 border-t border-border/40 mt-1">
                                <span className="text-muted-foreground">Réf. facture PO Odoo</span>
                                <span className="font-mono font-semibold">{poRef}</span>
                            </div>
                        )}
                    </div>

                    <div className="space-y-1">
                        <Label className="text-xs">Référence facture *</Label>
                        <Input
                            value={invoiceReference}
                            onChange={(e) => setInvoiceReference(e.target.value)}
                            placeholder="INV-9981"
                            className="h-8 text-xs font-mono"
                            required
                        />
                    </div>

                    {mismatch && (
                        <div className="rounded-md border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-2 text-[11px]">
                            <div className="flex items-start gap-1.5 text-amber-800 dark:text-amber-300">
                                <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                                <div className="flex-1">
                                    <p className="font-semibold">Références différentes</p>
                                    <p className="text-[10px] mt-0.5">
                                        Saisie : <span className="font-mono">{manual}</span> — PO :{" "}
                                        <span className="font-mono">{poRef}</span>
                                    </p>
                                </div>
                            </div>
                            <label className="flex items-center gap-1.5 mt-2 text-[10px] cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={forceMismatch}
                                    onChange={(e) => setForceMismatch(e.target.checked)}
                                    className="rounded"
                                />
                                Forcer malgré l'écart
                            </label>
                        </div>
                    )}

                    {!mismatch && poRef && manual && (
                        <div className="flex items-center gap-1 text-[10px] text-emerald-600">
                            <CheckCircle2 className="w-3 h-3" />
                            Références concordantes
                        </div>
                    )}

                    <DialogFooter className="gap-2 pt-2">
                        <Button type="button" variant="outline" size="sm"
                            onClick={onClose} className="h-7 text-xs">
                            Annuler
                        </Button>
                        <Button
                            type="submit"
                            size="sm"
                            disabled={submitting || (mismatch && !forceMismatch)}
                            className={`h-7 text-xs ${color}`}
                        >
                            {submitting && <Loader2 className="w-3 h-3 animate-spin mr-1" />}
                            {isValidate ? "Valider" : "Confirmer"}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}