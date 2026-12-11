"use client";

import { useMemo } from "react";
import {
    ColumnDef,
    flexRender,
    getCoreRowModel,
    getPaginationRowModel,
    useReactTable,
} from "@tanstack/react-table";
import {
    ChevronLeft, ChevronRight, FileText, ExternalLink,
    CheckCircle2, AlertTriangle, ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
    Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type { PurchaseIntention } from "../_lib/types";

const fmt = (n: number | null) =>
    n == null
        ? "—"
        : n.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const fmtDate = (s: string | null) =>
    s
        ? new Date(s).toLocaleString("fr-FR", {
            day: "2-digit", month: "2-digit", year: "numeric",
            hour: "2-digit", minute: "2-digit",
        })
        : "—";

const HEADER_BG = "bg-slate-900 dark:bg-slate-950 text-white";

const STATUS_STYLE: Record<string, string> = {
    draft: "bg-slate-100 text-slate-700 border-slate-200",
    validated: "bg-amber-50 text-amber-700 border-amber-200",
    confirmed: "bg-emerald-50 text-emerald-700 border-emerald-200",
    cancelled: "bg-rose-50 text-rose-700 border-rose-200",
};

const STATUS_LABEL: Record<string, string> = {
    draft: "Brouillon",
    validated: "Validée",
    confirmed: "Confirmée",
    cancelled: "Annulée",
};

interface Props {
    data: PurchaseIntention[];
    onAction: (intention: PurchaseIntention, action: "validate" | "confirm") => void;
}

export default function IntentionsTable({ data, onAction }: Props) {
    const columns = useMemo<ColumnDef<PurchaseIntention>[]>(
        () => [
            {
                accessorKey: "createdAt",
                header: "Créé le",
                cell: (i) => <span className="text-[11px] font-mono">{fmtDate(i.getValue() as string)}</span>,
            },
            {
                accessorKey: "supplierName",
                header: "Fournisseur",
                cell: (i) => (
                    <span className="text-[11px] font-medium">
                        {(i.getValue() as string) || "—"}
                        <span className="text-muted-foreground text-[9px] ml-1">#{i.row.original.supplierId}</span>
                    </span>
                ),
            },
            {
                accessorKey: "purchaseOrderName",
                header: "PO Odoo",
                cell: (i) => (
                    <span className="text-[11px] font-mono text-sky-600">
                        {(i.getValue() as string) || "—"}
                    </span>
                ),
            },
            {
                accessorKey: "accountCode",
                header: "Compte",
                cell: (i) => (
                    <span className="text-[11px] font-mono">
                        {(i.getValue() as string) || `#${i.row.original.accountId}`}
                    </span>
                ),
            },
            {
                accessorKey: "totalExpected",
                header: "Total prévu",
                cell: (i) => (
                    <span className="text-[11px] font-mono font-bold text-right block">
                        {fmt(i.getValue() as number)} $
                    </span>
                ),
            },
            {
                accessorKey: "totalOdoo",
                header: "Total Odoo",
                cell: (i) => (
                    <span className="text-[11px] font-mono font-bold text-right block">
                        {fmt(i.getValue() as number | null)} $
                    </span>
                ),
            },
            {
                accessorKey: "invoiceReference",
                header: "Réf. facture",
                cell: (i) => {
                    const v = i.getValue() as string | null;
                    return v ? (
                        <span className="text-[11px] font-mono">{v}</span>
                    ) : (
                        <span className="text-[10px] text-amber-600 italic">À renseigner</span>
                    );
                },
            },
            {
                // 🔹 Nouvelle colonne de concordance
                accessorKey: "poInvoiceReference",
                header: "Réf. PO (concordance)",
                cell: (i) => {
                    const poRef = i.getValue() as string | null;
                    const manualRef = i.row.original.invoiceReference;
                    if (!poRef) {
                        return <span className="text-[10px] text-muted-foreground">—</span>;
                    }
                    const hasManual = !!manualRef && manualRef.trim().length > 0;
                    const matches =
                        hasManual &&
                        manualRef!.trim().toLowerCase() === poRef.trim().toLowerCase();

                    return (
                        <div className="flex items-center gap-1.5">
                            <span className="text-[11px] font-mono">{poRef}</span>
                            {hasManual ? (
                                matches ? (
                                    <CheckCircle2 className="w-3 h-3 text-emerald-600" aria-label="Concordance OK" />
                                ) : (
                                    <AlertTriangle className="w-3 h-3 text-amber-600" aria-label="Références différentes" />
                                )
                            ) : (
                                <span className="text-[9px] text-muted-foreground italic">non saisi</span>
                            )}
                        </div>
                    );
                },
            },
            {
                accessorKey: "proofPath",
                header: "Preuve",
                cell: (i) =>
                    i.getValue() ? (
                        <a
                            href={`/api/controls/purchase-settlement/intentions?path=${encodeURIComponent(
                                i.getValue() as string,
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[10px] text-sky-600 hover:underline"
                        >
                            <FileText className="w-3 h-3" />
                            Voir
                            <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                    ) : (
                        <span className="text-[10px] text-muted-foreground">—</span>
                    ),
            },
            {
                accessorKey: "status",
                header: "Statut",
                cell: (i) => {
                    const s = i.getValue() as string;
                    return (
                        <Badge variant="outline" className={cn("text-[9px] uppercase", STATUS_STYLE[s])}>
                            {STATUS_LABEL[s] ?? s}
                        </Badge>
                    );
                },
            },
            {
                id: "actions",
                header: "Action",
                cell: (i) => {
                    const row = i.row.original;
                    if (row.status === "draft") {
                        return (
                            <Button
                                size="sm"
                                variant="outline"
                                className="h-6 px-2 text-[10px] gap-1 border-amber-300 text-amber-700 hover:bg-amber-50"
                                onClick={() => onAction(row, "validate")}
                            >
                                <CheckCircle2 className="w-3 h-3" />
                                Valider
                            </Button>
                        );
                    }
                    if (row.status === "validated") {
                        return (
                            <Button
                                size="sm"
                                variant="outline"
                                className="h-6 px-2 text-[10px] gap-1 border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                                onClick={() => onAction(row, "confirm")}
                            >
                                <ShieldCheck className="w-3 h-3" />
                                Confirmer
                            </Button>
                        );
                    }
                    return <span className="text-[10px] text-muted-foreground">—</span>;
                },
            },
        ],
        [onAction],
    );

    const table = useReactTable({
        data,
        columns,
        getCoreRowModel: getCoreRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        initialState: { pagination: { pageSize: 15 } },
    });

    return (
        <div className="rounded-lg border border-border/60 bg-card overflow-hidden">
            <Table className="w-full text-[11px]">
                <TableHeader className={HEADER_BG}>
                    {table.getHeaderGroups().map((hg) => (
                        <TableRow key={hg.id} className={cn("border-none", HEADER_BG)}>
                            {hg.headers.map((h) => (
                                <TableHead
                                    key={h.id}
                                    className={cn("py-2 px-3 text-[10px] text-white uppercase text-left", HEADER_BG)}
                                >
                                    {flexRender(h.column.columnDef.header, h.getContext())}
                                </TableHead>
                            ))}
                        </TableRow>
                    ))}
                </TableHeader>
                <TableBody className="divide-y divide-border/40">
                    {table.getRowModel().rows.length === 0 ? (
                        <TableRow>
                            <TableCell colSpan={columns.length} className="py-8 text-center text-muted-foreground italic">
                                Aucune intention enregistrée depuis le 11/12/2026.
                            </TableCell>
                        </TableRow>
                    ) : (
                        table.getRowModel().rows.map((row) => (
                            <TableRow key={row.id} className="hover:bg-accent/30">
                                {row.getVisibleCells().map((cell) => (
                                    <TableCell key={cell.id} className="py-2 px-3">
                                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                    </TableCell>
                                ))}
                            </TableRow>
                        ))
                    )}
                </TableBody>
            </Table>

            <div className="flex items-center justify-between p-3 border-t border-border/60 bg-muted/20">
                <span className="text-[10px] text-muted-foreground">
                    Page {table.getState().pagination.pageIndex + 1} /{" "}
                    {Math.max(1, table.getPageCount())} ·{" "}
                    {table.getFilteredRowModel().rows.length} ligne(s)
                </span>
                <div className="flex items-center gap-1">
                    <Button size="sm" variant="outline" className="h-6 px-2 text-[10px]"
                        onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()}>
                        <ChevronLeft className="w-3 h-3" /> Préc.
                    </Button>
                    <Button size="sm" variant="outline" className="h-6 px-2 text-[10px]"
                        onClick={() => table.nextPage()} disabled={!table.getCanNextPage()}>
                        Suiv. <ChevronRight className="w-3 h-3" />
                    </Button>
                </div>
            </div>
        </div>
    );
}