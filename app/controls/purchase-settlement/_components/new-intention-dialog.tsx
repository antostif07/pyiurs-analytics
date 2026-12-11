"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Plus, Upload, AlertTriangle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import type { TrackedAccount } from "../_lib/server/account-service";
import type { SettlementPoOption } from "../_lib/server/purchase-orders-service";

const fmt = (n: number) =>
    n.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

interface Props {
    open: boolean;
    onOpenChange: (v: boolean) => void;
    accounts: TrackedAccount[];
    purchaseOrders: SettlementPoOption[];
}

export default function NewIntentionDialog({
    open,
    onOpenChange,
    accounts,
    purchaseOrders,
}: Props) {
    const router = useRouter();
    const [submitting, setSubmitting] = useState(false);

    const [supplierId, setSupplierId] = useState<string>("");
    const [purchaseOrderId, setPurchaseOrderId] = useState<string>("");
    const [accountId, setAccountId] = useState<string>("");
    const [totalExpected, setTotalExpected] = useState("");
    const [totalOdoo, setTotalOdoo] = useState("");
    const [invoiceReference, setInvoiceReference] = useState("");
    const [poInvoiceReference, setPoInvoiceReference] = useState<string>("");
    const [notes, setNotes] = useState("");
    const [proof, setProof] = useState<File | null>(null);

    const suppliers = useMemo(() => {
        const map = new Map<number, string>();
        for (const po of purchaseOrders) {
            if (!map.has(po.partnerId)) map.set(po.partnerId, po.partnerName);
        }
        return Array.from(map.entries())
            .map(([id, name]) => ({ id, name }))
            .sort((a, b) => a.name.localeCompare(b.name, "fr"));
    }, [purchaseOrders]);

    const filteredPos = useMemo(() => {
        if (!supplierId) return [];
        const sid = Number(supplierId);
        return purchaseOrders.filter((po) => po.partnerId === sid);
    }, [purchaseOrders, supplierId]);

    const supplierOptions: ComboboxOption[] = useMemo(
        () =>
            suppliers.map((s) => ({
                value: String(s.id),
                label: s.name,
                keywords: `#${s.id}`,
                render: (
                    <span className="flex items-center justify-between w-full gap-2">
                        <span className="truncate">{s.name}</span>
                        <span className="text-[9px] text-muted-foreground font-mono">#{s.id}</span>
                    </span>
                ),
            })),
        [suppliers],
    );

    const poOptions: ComboboxOption[] = useMemo(
        () =>
            filteredPos.map((po) => ({
                value: String(po.id),
                label: po.name,
                keywords: `${fmt(po.amountTotal)}`,
                render: (
                    <span className="flex items-center justify-between w-full gap-2">
                        <span className="font-mono font-bold text-sky-600">{po.name}</span>
                        <span className="text-[9px] text-muted-foreground font-mono">
                            {fmt(po.amountTotal)} $
                        </span>
                    </span>
                ),
            })),
        [filteredPos],
    );

    const accountOptions: ComboboxOption[] = useMemo(
        () =>
            accounts.map((a) => ({
                value: String(a.id),
                label: `${a.code} · ${a.name}`,
                keywords: a.code,
                render: (
                    <span className="font-mono">
                        {a.code} · {a.name}
                    </span>
                ),
            })),
        [accounts],
    );

    const handleSupplierChange = (val: string) => {
        setSupplierId(val);
        setPurchaseOrderId("");
        setTotalOdoo("");
        setPoInvoiceReference("");
    };

    const handlePoChange = (val: string) => {
        setPurchaseOrderId(val);
        if (!val) {
            setTotalOdoo("");
            setPoInvoiceReference("");
            return;
        }
        const po = purchaseOrders.find((p) => String(p.id) === val);
        if (po) {
            setTotalOdoo(String(po.amountTotal));
            setPoInvoiceReference(po.partnerRef ?? "");
        }
    };

    const reset = () => {
        setSupplierId(""); setPurchaseOrderId(""); setAccountId("");
        setTotalExpected(""); setTotalOdoo(""); setInvoiceReference("");
        setPoInvoiceReference(""); setNotes(""); setProof(null);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!supplierId || !accountId) {
            toast.error("Fournisseur et compte sont obligatoires.");
            return;
        }
        setSubmitting(true);
        try {
            const acc = accounts.find((a) => String(a.id) === accountId);
            if (!acc) throw new Error("Compte invalide.");
            const supplier = suppliers.find((s) => String(s.id) === supplierId);
            if (!supplier) throw new Error("Fournisseur invalide.");
            const po = purchaseOrderId
                ? purchaseOrders.find((p) => String(p.id) === purchaseOrderId) ?? null
                : null;

            const fd = new FormData();
            fd.append("supplierId", String(supplier.id));
            fd.append("supplierName", supplier.name);
            if (po) {
                fd.append("purchaseOrderId", String(po.id));
                fd.append("purchaseOrderName", po.name);
                if (po.partnerRef) fd.append("poInvoiceReference", po.partnerRef);
            }
            fd.append("accountId", String(acc.id));
            fd.append("accountCode", acc.code);
            fd.append("accountName", acc.name);
            fd.append("totalExpected", totalExpected || "0");
            if (totalOdoo) fd.append("totalOdoo", totalOdoo);
            if (invoiceReference.trim()) fd.append("invoiceReference", invoiceReference.trim());
            if (notes) fd.append("notes", notes);
            if (proof) fd.append("proof", proof);

            const res = await fetch("/api/controls/purchase-settlement/intentions", {
                method: "POST",
                body: fd,
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);

            toast.success("Intention enregistrée");
            reset();
            onOpenChange(false);
            router.refresh();
        } catch (e: any) {
            toast.error(e.message);
        } finally {
            setSubmitting(false);
        }
    };

    // Concordance live dans le formulaire
    const concordance =
        invoiceReference.trim() && poInvoiceReference.trim()
            ? invoiceReference.trim().toLowerCase() === poInvoiceReference.trim().toLowerCase()
                ? "match"
                : "mismatch"
            : null;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-lg rounded-xl p-5">
                <DialogHeader>
                    <DialogTitle className="text-sm font-bold flex items-center gap-2">
                        <Plus className="w-4 h-4 text-sky-600" />
                        Nouvelle intention de commande
                    </DialogTitle>
                </DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-3 pt-2">
                    <div className="space-y-1">
                        <Label className="text-xs">Fournisseur (P.FEM / P.BTY / P.KID) *</Label>
                        <Combobox
                            options={supplierOptions}
                            value={supplierId}
                            onChange={handleSupplierChange}
                            placeholder="— Choisir un fournisseur —"
                            searchPlaceholder="Rechercher un fournisseur…"
                            emptyMessage="Aucun fournisseur trouvé."
                        />
                    </div>

                    <div className="space-y-1">
                        <Label className="text-xs">
                            Bon de commande Odoo
                            <span className="text-muted-foreground text-[10px] ml-1">(optionnel)</span>
                        </Label>
                        <Combobox
                            options={poOptions}
                            value={purchaseOrderId}
                            onChange={handlePoChange}
                            placeholder={supplierId ? "— Choisir un PO (optionnel) —" : "Choisir d'abord un fournisseur"}
                            searchPlaceholder="Rechercher un PO…"
                            emptyMessage="Aucun PO pour ce fournisseur."
                            disabled={!supplierId}
                        />
                    </div>

                    <div className="space-y-1">
                        <Label className="text-xs">Compte de trésorerie *</Label>
                        <Combobox
                            options={accountOptions}
                            value={accountId}
                            onChange={setAccountId}
                            placeholder="— Choisir un compte —"
                            searchPlaceholder="Rechercher un compte…"
                            emptyMessage="Aucun compte."
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                            <Label className="text-xs">Total prévu ($) *</Label>
                            <Input type="number" step="0.01" value={totalExpected}
                                onChange={(e) => setTotalExpected(e.target.value)}
                                className="h-8 text-xs font-mono" required />
                        </div>
                        <div className="space-y-1">
                            <Label className="text-xs">Total Odoo ($)</Label>
                            <Input type="number" step="0.01" value={totalOdoo}
                                onChange={(e) => setTotalOdoo(e.target.value)}
                                className="h-8 text-xs font-mono"
                                readOnly
                                placeholder="Auto depuis PO" />
                        </div>
                    </div>

                    <div className="space-y-1">
                        <Label className="text-xs">
                            Référence facture
                            <span className="text-muted-foreground text-[10px] ml-1">
                                (manuelle — obligatoire à la validation)
                            </span>
                        </Label>
                        <Input
                            value={invoiceReference}
                            onChange={(e) => setInvoiceReference(e.target.value)}
                            placeholder="INV-9981"
                            className="h-8 text-xs font-mono"
                        />
                        {poInvoiceReference && (
                            <div
                                className={`flex items-center gap-1 text-[10px] mt-0.5 ${concordance === "match"
                                        ? "text-emerald-600"
                                        : concordance === "mismatch"
                                            ? "text-amber-600"
                                            : "text-muted-foreground"
                                    }`}
                            >
                                {concordance === "match" && <CheckCircle2 className="w-3 h-3" />}
                                {concordance === "mismatch" && <AlertTriangle className="w-3 h-3" />}
                                <span>
                                    Réf. PO Odoo : <span className="font-mono font-semibold">{poInvoiceReference}</span>
                                </span>
                            </div>
                        )}
                    </div>

                    <div className="space-y-1">
                        <Label className="text-xs flex items-center gap-1">
                            <Upload className="w-3 h-3" /> Preuve (PDF / image)
                        </Label>
                        <Input type="file" accept=".pdf,image/*"
                            onChange={(e) => setProof(e.target.files?.[0] ?? null)}
                            className="h-8 text-xs" />
                    </div>

                    <DialogFooter className="gap-2 pt-2">
                        <Button type="button" variant="outline" size="sm"
                            onClick={() => onOpenChange(false)} className="h-7 text-xs">
                            Annuler
                        </Button>
                        <Button type="submit" size="sm" disabled={submitting}
                            className="h-7 text-xs bg-sky-600 hover:bg-sky-700">
                            {submitting && <Loader2 className="w-3 h-3 animate-spin mr-1" />}
                            Enregistrer (brouillon)
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}