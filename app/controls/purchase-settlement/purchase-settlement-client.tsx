"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
    Scale,
    Plus,
    DollarSign,
    Receipt,
    Truck,
    CheckCircle2,
    AlertCircle,
    Trash2,
    ShieldCheck,
    Loader2,
} from "lucide-react";

import ReportPageHeader from "@/components/new-ui/layout/report-page-header";
import { ReportSection } from "@/components/new-ui/layout/report-section";
import CeoKpiCard from "@/app/ceo-report/_components/ceo-kpi-card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from "@/components/ui/dialog";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { SettlementBatch, SettlementExpenseType } from "./_lib/types";
import { computeSettlement } from "./_lib/calculations";
import SettlementFilters from "./_components/settlement-filters";

const fmt = (n: number) =>
    n.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const HEADER_BG = "bg-slate-900 dark:bg-slate-950 text-white";

interface Props {
    initialBatches: SettlementBatch[];
    currentYear: number;
    initialFrom: string;
    initialTo: string;
    initialStatus: string;
    initialSource: string;
}


export default function PurchaseSettlementClient({
    initialBatches,
    currentYear,
    initialFrom,
    initialTo,
    initialStatus,
    initialSource,
}: Props) {
    const router = useRouter();
    const [batches, setBatches] = useState<SettlementBatch[]>(initialBatches);

    // États de filtres
    const [from, setFrom] = useState(initialFrom);
    const [to, setTo] = useState(initialTo);
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState(initialStatus);
    const [sourceFilter, setSourceFilter] = useState(initialSource);

    // Dialogs
    const [createBatchOpen, setCreateBatchOpen] = useState(false);
    const [addPoOpen, setAddPoOpen] = useState(false);
    const [addExpenseOpen, setAddExpenseOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    // Form states
    const [newBatchTitle, setNewBatchTitle] = useState("");
    const [newBatchMonth, setNewBatchMonth] = useState(String(new Date().getMonth() + 1));
    const [newBatchDisbursed, setNewBatchDisbursed] = useState("");
    const [newBatchSource, setNewBatchSource] = useState("Banque / Turquie");

    const [poName, setPoName] = useState("");
    const [poSupplier, setPoSupplier] = useState("");
    const [poInvoiceNum, setPoInvoiceNum] = useState("");
    const [poAmount, setPoAmount] = useState("");

    const [expType, setExpType] = useState<SettlementExpenseType>("fret");
    const [expDesc, setExpDesc] = useState("");
    const [expAmount, setExpAmount] = useState("");

    // Sources disponibles pour le filtre
    const availableSources = useMemo(
        () => Array.from(new Set(batches.map((b) => b.sourceFund).filter(Boolean))),
        [batches],
    );

    // Campagnes filtrées
    const filteredBatches = useMemo(() => {
        return batches.filter((b) => {
            if (statusFilter === "cleared" && b.status !== "cleared") return false;
            if (statusFilter === "pending" && b.status === "cleared") return false;
            if (sourceFilter !== "all" && b.sourceFund !== sourceFilter) return false;
            return true;
        });
    }, [batches, statusFilter, sourceFilter]);

    const [activeBatchId, setActiveBatchId] = useState<string>(
        filteredBatches[0]?.id ?? batches[0]?.id ?? "",
    );

    const activeBatch =
        filteredBatches.find((b) => b.id === activeBatchId) ||
        batches.find((b) => b.id === activeBatchId) ||
        filteredBatches[0] ||
        batches[0];

    const calc = useMemo(() => {
        if (!activeBatch) {
            return {
                totalDisbursed: 0,
                totalPos: 0,
                totalExpenses: 0,
                totalJustified: 0,
                difference: 0,
                isZero: false,
            };
        }
        return computeSettlement(activeBatch);
    }, [activeBatch]);

    // Filtrage textuel dans les tableaux du lot actif
    const filteredPos = useMemo(() => {
        if (!activeBatch) return [];
        const q = search.trim().toLowerCase();
        if (!q) return activeBatch.pos;
        return activeBatch.pos.filter(
            (p) =>
                p.poName.toLowerCase().includes(q) ||
                p.supplierName.toLowerCase().includes(q) ||
                (p.invoiceNumber ?? "").toLowerCase().includes(q),
        );
    }, [activeBatch, search]);

    const filteredExpenses = useMemo(() => {
        if (!activeBatch) return [];
        const q = search.trim().toLowerCase();
        if (!q) return activeBatch.expenses;
        return activeBatch.expenses.filter(
            (e) =>
                e.description.toLowerCase().includes(q) ||
                e.expenseType.toLowerCase().includes(q),
        );
    }, [activeBatch, search]);

    // Actions
    const handleCreateBatch = async (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);
        try {
            const res = await fetch("/api/controls/purchase-settlement", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    action: "create_batch",
                    payload: {
                        title: newBatchTitle.trim() || `Campagne Achats M${newBatchMonth}`,
                        month: Number(newBatchMonth),
                        year: currentYear,
                        sourceFund: newBatchSource.trim() || "Banque / Turquie",
                        totalDisbursed: Number(newBatchDisbursed) || 0,
                    },
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            toast.success("Campagne de décaissement créée");
            setCreateBatchOpen(false);
            router.refresh();
        } catch (e: any) {
            toast.error(e.message);
        } finally {
            setSubmitting(false);
        }
    };

    const handleAddPo = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!activeBatch) return;
        setSubmitting(true);
        try {
            const res = await fetch("/api/controls/purchase-settlement", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    action: "add_po",
                    batchId: activeBatch.id,
                    payload: {
                        odooPoId: Date.now(),
                        poName: poName.trim().toUpperCase(),
                        supplierName: poSupplier.trim(),
                        invoiceNumber: poInvoiceNum.trim() || null,
                        invoiceAmount: Number(poAmount) || 0,
                        currency: "USD",
                    },
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            toast.success("Facture PO rattachée");
            setAddPoOpen(false);
            setPoName("");
            setPoSupplier("");
            setPoInvoiceNum("");
            setPoAmount("");
            router.refresh();
        } catch (e: any) {
            toast.error(e.message);
        } finally {
            setSubmitting(false);
        }
    };

    const handleAddExpense = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!activeBatch) return;
        setSubmitting(true);
        try {
            const res = await fetch("/api/controls/purchase-settlement", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    action: "add_expense",
                    batchId: activeBatch.id,
                    payload: {
                        expenseType: expType,
                        description: expDesc.trim(),
                        amount: Number(expAmount) || 0,
                    },
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            toast.success("Frais logistique ajouté");
            setAddExpenseOpen(false);
            setExpDesc("");
            setExpAmount("");
            router.refresh();
        } catch (e: any) {
            toast.error(e.message);
        } finally {
            setSubmitting(false);
        }
    };

    const handleDeleteItem = async (type: "po" | "expense", id: string) => {
        if (!confirm("Supprimer cette ligne de justification ?")) return;
        try {
            const res = await fetch("/api/controls/purchase-settlement", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    action: type === "po" ? "delete_po" : "delete_expense",
                    payload: { id },
                }),
            });
            if (!res.ok) throw new Error("Échec suppression");
            toast.success("Ligne supprimée");
            router.refresh();
        } catch (e: any) {
            toast.error(e.message);
        }
    };

    const handleLockCleared = async () => {
        if (!calc.isZero) {
            toast.error("L'écart doit être strictement nul (0.00 $) pour apurer le compte.");
            return;
        }
        if (!confirm("Confirmer l'apurement à 0.00 $ et verrouiller le dossier ?")) return;

        setSubmitting(true);
        try {
            const res = await fetch("/api/controls/purchase-settlement", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    action: "lock_cleared",
                    batchId: activeBatch.id,
                }),
            });
            if (!res.ok) throw new Error("Erreur de verrouillage");
            toast.success("Dossier Apuré à Zéro et Verrouillé avec Succès !");
            router.refresh();
        } catch (e: any) {
            toast.error(e.message);
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="space-y-4">
            <ReportPageHeader
                title="Rapprochement Achats & Apurement à Zéro"
                subtitle="Justification intégrale des fonds décaissés (Turquie/Banque) par PO Odoo et factures frais"
                badge={{
                    label: activeBatch?.status === "cleared" ? "Apuré à 0.00 $" : "En cours d'apurement",
                    tone: activeBatch?.status === "cleared" ? "emerald" : "amber",
                }}
                extraActions={
                    <div className="flex items-center gap-2">
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setCreateBatchOpen(true)}
                            className="h-7 px-2.5 text-[11px] gap-1.5"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            Nouveau Décaissement
                        </Button>

                        <Button
                            size="sm"
                            disabled={!calc.isZero || activeBatch?.status === "cleared" || submitting}
                            onClick={handleLockCleared}
                            className={cn(
                                "h-7 px-3 text-[11px] gap-1.5 font-bold text-white",
                                calc.isZero && activeBatch?.status !== "cleared"
                                    ? "bg-emerald-600 hover:bg-emerald-700 animate-pulse shadow-md"
                                    : "bg-muted text-muted-foreground cursor-not-allowed",
                            )}
                        >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Apurer à Zéro
                        </Button>
                    </div>
                }
            >
                {/* Filtres Année, Statut, Source et Recherche */}
                <SettlementFilters
                    from={from}
                    to={to}
                    status={statusFilter}
                    source={sourceFilter}
                    search={search}
                    availableSources={availableSources}
                    onSearchChange={setSearch}
                />
            </ReportPageHeader>

            <div className="p-4 sm:p-5 space-y-4">
                {/* Sélecteur de Campagne active */}
                {filteredBatches.length > 0 ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-border/60 bg-card shadow-2xs">
                        <div className="flex items-center gap-2">
                            <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                                Campagne active :
                            </span>
                            <Select value={activeBatch?.id ?? ""} onValueChange={setActiveBatchId}>
                                <SelectTrigger className="h-8 min-w-[280px] text-xs bg-secondary/50 font-semibold">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {filteredBatches.map((b) => (
                                        <SelectItem key={b.id} value={b.id} className="text-xs">
                                            {b.title} ({fmt(b.totalDisbursed)} $) · {b.sourceFund}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="flex items-center gap-2">
                            <Badge variant="outline" className="h-6 px-2 text-[10.5px]">
                                Mois {activeBatch?.periodMonth} / {activeBatch?.periodYear}
                            </Badge>
                            <Badge
                                variant="outline"
                                className={cn(
                                    "h-6 px-2 text-[10.5px] font-semibold",
                                    activeBatch?.status === "cleared"
                                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                        : "bg-amber-50 text-amber-700 border-amber-200",
                                )}
                            >
                                {activeBatch?.status === "cleared" ? "Apuré" : "En cours"}
                            </Badge>
                        </div>
                    </div>
                ) : (
                    <div className="p-6 text-center rounded-xl border border-dashed border-border/80 bg-card text-xs text-muted-foreground">
                        Aucun décaissement trouvé pour ces critères. Cliquez sur « Nouveau Décaissement » pour en créer un.
                    </div>
                )}

                {/* BANDEAU KPIS APUREMENT */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <CeoKpiCard
                        label="1. Total Décaissé"
                        value={`${fmt(calc.totalDisbursed)} $`}
                        subtitle={activeBatch?.sourceFund || "Banque / Turquie"}
                        icon={<DollarSign className="w-3.5 h-3.5" />}
                        iconColor="text-sky-600"
                        iconBg="bg-sky-50 dark:bg-sky-950/40"
                    />

                    <CeoKpiCard
                        label="2. Factures PO Odoo"
                        value={`${fmt(calc.totalPos)} $`}
                        subtitle={`${activeBatch?.pos.length || 0} commande(s) liée(s)`}
                        icon={<Receipt className="w-3.5 h-3.5" />}
                        iconColor="text-indigo-600"
                        iconBg="bg-indigo-50 dark:bg-indigo-950/40"
                    />

                    <CeoKpiCard
                        label="3. Frais (Fret/Transit)"
                        value={`${fmt(calc.totalExpenses)} $`}
                        subtitle={`${activeBatch?.expenses.length || 0} facture(s) annexe(s)`}
                        icon={<Truck className="w-3.5 h-3.5" />}
                        iconColor="text-violet-600"
                        iconBg="bg-violet-50 dark:bg-violet-950/40"
                    />

                    {/* ÉCART / BALANCE */}
                    <div
                        className={cn(
                            "rounded-xl border p-4 shadow-2xs flex flex-col justify-between transition-colors",
                            calc.isZero
                                ? "bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800"
                                : "bg-rose-50/60 dark:bg-rose-950/20 border-rose-300 dark:border-rose-800",
                        )}
                    >
                        <div className="flex items-center justify-between">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                4. Écart à Apurer
                            </span>
                            {calc.isZero ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            ) : (
                                <AlertCircle className="w-4 h-4 text-rose-600 animate-bounce" />
                            )}
                        </div>
                        <div className="my-1">
                            <p
                                className={cn(
                                    "text-2xl font-bold font-mono tabular-nums",
                                    calc.isZero
                                        ? "text-emerald-700 dark:text-emerald-400"
                                        : "text-rose-700 dark:text-rose-400",
                                )}
                            >
                                {fmt(calc.difference)} $
                            </p>
                        </div>
                        <span className="text-[10px] text-muted-foreground">
                            {calc.isZero
                                ? "Équilibre parfait : 100% justifié"
                                : `Reste ${fmt(Math.abs(calc.difference))} $ à justifier`}
                        </span>
                    </div>
                </div>

                {/* TABLES SYNCHRONISÉES : POS & FRAIS */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {/* TABLE 2 : LIAISON PO */}
                    <ReportSection
                        index={2}
                        title={`Liaison PO Odoo (${filteredPos.length} / ${activeBatch?.pos.length || 0})`}
                    >
                        <div className="rounded-lg border border-border/60 bg-card overflow-hidden">
                            <div className="p-3 bg-muted/20 border-b border-border/60 flex justify-between items-center">
                                <span className="text-xs font-semibold">Bons de Commande Fournisseur</span>
                                {activeBatch?.status !== "cleared" && (
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => setAddPoOpen(true)}
                                        className="h-6 px-2 text-[10px] gap-1 border-sky-300 text-sky-700"
                                    >
                                        <Plus className="w-3 h-3" />
                                        Rattacher PO
                                    </Button>
                                )}
                            </div>

                            <Table className="w-full text-[11px]">
                                <TableHeader className={HEADER_BG}>
                                    <TableRow className={cn("border-none", HEADER_BG)}>
                                        <TableHead className={cn("py-2 px-3 text-[10px] text-white uppercase text-left", HEADER_BG)}>PO</TableHead>
                                        <TableHead className={cn("py-2 px-3 text-[10px] text-white uppercase text-left", HEADER_BG)}>Fournisseur</TableHead>
                                        <TableHead className={cn("py-2 px-3 text-[10px] text-white uppercase text-center", HEADER_BG)}>N° Facture</TableHead>
                                        <TableHead className={cn("py-2 px-3 text-[10px] text-white uppercase text-right", HEADER_BG)}>Montant</TableHead>
                                        <TableHead className={cn("py-2 px-3 text-[10px] text-white uppercase text-right w-10", HEADER_BG)}></TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody className="divide-y divide-border/40">
                                    {filteredPos.length === 0 ? (
                                        <TableRow>
                                            <TableCell colSpan={5} className="py-8 text-center text-muted-foreground italic">
                                                Aucun PO trouvé.
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        filteredPos.map((p) => (
                                            <TableRow key={p.id} className="hover:bg-accent/30">
                                                <TableCell className="py-2 px-3 font-mono font-bold text-sky-600 dark:text-sky-400">
                                                    {p.poName}
                                                </TableCell>
                                                <TableCell className="py-2 px-3 font-medium truncate max-w-[140px]" title={p.supplierName}>
                                                    {p.supplierName}
                                                </TableCell>
                                                <TableCell className="py-2 px-3 text-center font-mono">
                                                    {p.invoiceNumber || "—"}
                                                </TableCell>
                                                <TableCell className="py-2 px-3 text-right font-mono font-bold">
                                                    {fmt(p.invoiceAmount)} $
                                                </TableCell>
                                                <TableCell className="py-2 px-3 text-right">
                                                    {activeBatch?.status !== "cleared" && (
                                                        <button
                                                            onClick={() => handleDeleteItem("po", p.id)}
                                                            className="text-rose-500 hover:text-rose-700 p-1"
                                                        >
                                                            <Trash2 className="w-3.5 h-3.5" />
                                                        </button>
                                                    )}
                                                </TableCell>
                                            </TableRow>
                                        ))
                                    )}
                                </TableBody>
                            </Table>
                        </div>
                    </ReportSection>

                    {/* TABLE 3 : FRAIS LOGISTIQUES */}
                    <ReportSection
                        index={3}
                        title={`Frais Logistiques & Acheteur (${filteredExpenses.length} / ${activeBatch?.expenses.length || 0})`}
                    >
                        <div className="rounded-lg border border-border/60 bg-card overflow-hidden">
                            <div className="p-3 bg-muted/20 border-b border-border/60 flex justify-between items-center">
                                <span className="text-xs font-semibold">Fret, Transit &amp; Commissions</span>
                                {activeBatch?.status !== "cleared" && (
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => setAddExpenseOpen(true)}
                                        className="h-6 px-2 text-[10px] gap-1 border-violet-300 text-violet-700"
                                    >
                                        <Plus className="w-3 h-3" />
                                        Ajouter Frais
                                    </Button>
                                )}
                            </div>

                            <Table className="w-full text-[11px]">
                                <TableHeader className={HEADER_BG}>
                                    <TableRow className={cn("border-none", HEADER_BG)}>
                                        <TableHead className={cn("py-2 px-3 text-[10px] text-white uppercase text-left", HEADER_BG)}>Type</TableHead>
                                        <TableHead className={cn("py-2 px-3 text-[10px] text-white uppercase text-left", HEADER_BG)}>Description</TableHead>
                                        <TableHead className={cn("py-2 px-3 text-[10px] text-white uppercase text-right", HEADER_BG)}>Montant</TableHead>
                                        <TableHead className={cn("py-2 px-3 text-[10px] text-white uppercase text-right w-10", HEADER_BG)}></TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody className="divide-y divide-border/40">
                                    {filteredExpenses.length === 0 ? (
                                        <TableRow>
                                            <TableCell colSpan={4} className="py-8 text-center text-muted-foreground italic">
                                                Aucun frais logistique trouvé.
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        filteredExpenses.map((e) => (
                                            <TableRow key={e.id} className="hover:bg-accent/30">
                                                <TableCell className="py-2 px-3">
                                                    <Badge variant="outline" className="text-[9px] uppercase font-mono">
                                                        {e.expenseType}
                                                    </Badge>
                                                </TableCell>
                                                <TableCell className="py-2 px-3 font-medium">
                                                    {e.description}
                                                </TableCell>
                                                <TableCell className="py-2 px-3 text-right font-mono font-bold text-violet-600 dark:text-violet-400">
                                                    {fmt(e.amount)} $
                                                </TableCell>
                                                <TableCell className="py-2 px-3 text-right">
                                                    {activeBatch?.status !== "cleared" && (
                                                        <button
                                                            onClick={() => handleDeleteItem("expense", e.id)}
                                                            className="text-rose-500 hover:text-rose-700 p-1"
                                                        >
                                                            <Trash2 className="w-3.5 h-3.5" />
                                                        </button>
                                                    )}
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

            {/* MODAL 1 : NOUVEAU LOT DÉCAISSEMENT */}
            <Dialog open={createBatchOpen} onOpenChange={setCreateBatchOpen}>
                <DialogContent className="max-w-md rounded-xl p-5">
                    <DialogHeader>
                        <DialogTitle className="text-sm font-bold flex items-center gap-2">
                            <DollarSign className="w-4 h-4 text-sky-600" />
                            Nouveau Lot de Décaissement
                        </DialogTitle>
                    </DialogHeader>
                    <form onSubmit={handleCreateBatch} className="space-y-3 pt-2">
                        <div className="space-y-1">
                            <Label className="text-xs">Libellé du fonds *</Label>
                            <Input
                                placeholder="ex: Campagne Achats Turquie - Nov 2026"
                                value={newBatchTitle}
                                onChange={(e) => setNewBatchTitle(e.target.value)}
                                className="h-8 text-xs font-semibold"
                                required
                            />
                        </div>

                        <div className="space-y-1">
                            <Label className="text-xs">Origine / Source des fonds</Label>
                            <Input
                                placeholder="ex: Banque / Turquie, Caisse Centrale..."
                                value={newBatchSource}
                                onChange={(e) => setNewBatchSource(e.target.value)}
                                className="h-8 text-xs"
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                            <div className="space-y-1">
                                <Label className="text-xs">Mois</Label>
                                <Select value={newBatchMonth} onValueChange={setNewBatchMonth}>
                                    <SelectTrigger className="h-8 text-xs">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {Array.from({ length: 12 }, (_, i) => (
                                            <SelectItem key={i + 1} value={String(i + 1)} className="text-xs">
                                                Mois {i + 1}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-1">
                                <Label className="text-xs">Montant Total Décaissé ($) *</Label>
                                <Input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    placeholder="ex: 45000.00"
                                    value={newBatchDisbursed}
                                    onChange={(e) => setNewBatchDisbursed(e.target.value)}
                                    className="h-8 text-xs font-mono"
                                    required
                                />
                            </div>
                        </div>

                        <DialogFooter className="gap-2 pt-2">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setCreateBatchOpen(false)}
                                className="h-7 text-xs"
                            >
                                Annuler
                            </Button>
                            <Button
                                type="submit"
                                size="sm"
                                disabled={submitting}
                                className="h-7 text-xs bg-sky-600 hover:bg-sky-700"
                            >
                                {submitting && <Loader2 className="w-3 h-3 animate-spin mr-1" />}
                                Créer Campagne
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* MODAL 2 : RATTACHER UN PO */}
            <Dialog open={addPoOpen} onOpenChange={setAddPoOpen}>
                <DialogContent className="max-w-md rounded-xl p-5">
                    <DialogHeader>
                        <DialogTitle className="text-sm font-bold flex items-center gap-2">
                            <Receipt className="w-4 h-4 text-indigo-600" />
                            Rattacher un Bon de Commande (PO)
                        </DialogTitle>
                    </DialogHeader>
                    <form onSubmit={handleAddPo} className="space-y-3 pt-2">
                        <div className="grid grid-cols-2 gap-2">
                            <div className="space-y-1">
                                <Label className="text-xs">N° PO Odoo *</Label>
                                <Input
                                    placeholder="ex: P00412"
                                    value={poName}
                                    onChange={(e) => setPoName(e.target.value)}
                                    className="h-8 text-xs font-mono uppercase"
                                    required
                                />
                            </div>
                            <div className="space-y-1">
                                <Label className="text-xs">Fournisseur *</Label>
                                <Input
                                    placeholder="ex: P.BTY - L'Oreal"
                                    value={poSupplier}
                                    onChange={(e) => setPoSupplier(e.target.value)}
                                    className="h-8 text-xs"
                                    required
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                            <div className="space-y-1">
                                <Label className="text-xs">N° Facture Fournisseur</Label>
                                <Input
                                    placeholder="ex: INV-9981"
                                    value={poInvoiceNum}
                                    onChange={(e) => setPoInvoiceNum(e.target.value)}
                                    className="h-8 text-xs font-mono"
                                />
                            </div>
                            <div className="space-y-1">
                                <Label className="text-xs">Montant Facture ($) *</Label>
                                <Input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    placeholder="ex: 12500.50"
                                    value={poAmount}
                                    onChange={(e) => setPoAmount(e.target.value)}
                                    className="h-8 text-xs font-mono"
                                    required
                                />
                            </div>
                        </div>

                        <DialogFooter className="gap-2 pt-2">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setAddPoOpen(false)}
                                className="h-7 text-xs"
                            >
                                Annuler
                            </Button>
                            <Button
                                type="submit"
                                size="sm"
                                disabled={submitting}
                                className="h-7 text-xs bg-indigo-600 hover:bg-indigo-700"
                            >
                                {submitting && <Loader2 className="w-3 h-3 animate-spin mr-1" />}
                                Valider Rattachement
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* MODAL 3 : AJOUTER FRAIS LOGISTIQUE */}
            <Dialog open={addExpenseOpen} onOpenChange={setAddExpenseOpen}>
                <DialogContent className="max-w-md rounded-xl p-5">
                    <DialogHeader>
                        <DialogTitle className="text-sm font-bold flex items-center gap-2">
                            <Truck className="w-4 h-4 text-violet-600" />
                            Ajouter un Frais Logistique / Acheteur
                        </DialogTitle>
                    </DialogHeader>
                    <form onSubmit={handleAddExpense} className="space-y-3 pt-2">
                        <div className="space-y-1">
                            <Label className="text-xs">Type de frais *</Label>
                            <Select
                                value={expType}
                                onValueChange={(v: SettlementExpenseType) => setExpType(v)}
                            >
                                <SelectTrigger className="h-8 text-xs">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="fret" className="text-xs">
                                        Fret Aérien / Maritime
                                    </SelectItem>
                                    <SelectItem value="transit" className="text-xs">
                                        Transit &amp; Dédouanement
                                    </SelectItem>
                                    <SelectItem value="acheteur" className="text-xs">
                                        Forfait / Commission Acheteur
                                    </SelectItem>
                                    <SelectItem value="bancaire" className="text-xs">
                                        Frais de Transfert Bancaire
                                    </SelectItem>
                                    <SelectItem value="autre" className="text-xs">
                                        Autre dépense annexe
                                    </SelectItem>
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-1">
                            <Label className="text-xs">Description / Pièce d&apos;envoi *</Label>
                            <Input
                                placeholder="ex: Facture DHL Cargo AWB #99212"
                                value={expDesc}
                                onChange={(e) => setExpDesc(e.target.value)}
                                className="h-8 text-xs"
                                required
                            />
                        </div>

                        <div className="space-y-1">
                            <Label className="text-xs">Montant Décaissé ($) *</Label>
                            <Input
                                type="number"
                                step="0.01"
                                min="0"
                                placeholder="ex: 1850.00"
                                value={expAmount}
                                onChange={(e) => setExpAmount(e.target.value)}
                                className="h-8 text-xs font-mono"
                                required
                            />
                        </div>

                        <DialogFooter className="gap-2 pt-2">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setAddExpenseOpen(false)}
                                className="h-7 text-xs"
                            >
                                Annuler
                            </Button>
                            <Button
                                type="submit"
                                size="sm"
                                disabled={submitting}
                                className="h-7 text-xs bg-violet-600 hover:bg-violet-700"
                            >
                                {submitting && <Loader2 className="w-3 h-3 animate-spin mr-1" />}
                                Enregistrer le Frais
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}