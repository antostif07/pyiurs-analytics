"use client";

import { useMemo, useState } from "react";
import {
    flexRender,
    getCoreRowModel,
    getSortedRowModel,
    type TableMeta,
    useReactTable,
    type ColumnDef,
    type SortingState,
} from "@tanstack/react-table";
import { Save, Search, Trash2 } from "lucide-react";
import ProductImage from "@/components/new-ui/ProductImage";
import { Button } from "@/components/ui/button";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import {
    SortableHeader,
    formatOdooDate,
    formatUsd,
    parseOdooDateMs,
    type SelectedPromoItemView,
} from "./types";

interface SelectedTableMeta {
    priceDrafts: Record<string, string>;
    savingItemId: string | null;
    onDraftChange: (itemId: string, value: string) => void;
    onSavePrice: (item: SelectedPromoItemView) => void;
    onRemoveItem: (item: SelectedPromoItemView) => void;
}

interface PromoItemsTabTableProps {
    items: SelectedPromoItemView[];
    priceDrafts: Record<string, string>;
    savingItemId: string | null;
    onDraftChange: (itemId: string, value: string) => void;
    onSavePrice: (item: SelectedPromoItemView) => void;
    onRemoveItem: (item: SelectedPromoItemView) => void;
}

export default function PromoItemsTabTable({
    items,
    priceDrafts,
    savingItemId,
    onDraftChange,
    onSavePrice,
    onRemoveItem,
}: PromoItemsTabTableProps) {
    const [sorting, setSorting] = useState<SortingState>([]);
    const [localSearch, setLocalSearch] = useState("");

    const filteredItems = useMemo(() => {
        const q = localSearch.trim().toLowerCase();
        if (!q) return items;
        return items.filter(
            (it) =>
                it.hs_code.toLowerCase().includes(q) ||
                it.color.toLowerCase().includes(q)
        );
    }, [items, localSearch]);

    const columns = useMemo<ColumnDef<SelectedPromoItemView>[]>(
        () => [
            {
                accessorKey: "hs_code",
                header: ({ column }) => (
                    <SortableHeader column={column} title="Article / HS Code" />
                ),
                cell: ({ row }) => {
                    const item = row.original;
                    return (
                        <div className="flex items-center gap-3">
                            <div className="w-9 h-9 shrink-0 rounded overflow-hidden border border-border/50">
                                <ProductImage src={item.imageUrl} alt={item.hs_code} />
                            </div>
                            <div>
                                <div className="font-mono font-semibold text-foreground">
                                    {item.hs_code}
                                </div>
                                <div className="text-[10px] text-muted-foreground">
                                    {item.color || "Toutes couleurs"} • {item.variantCount}{" "}
                                    produit(s)
                                </div>
                            </div>
                        </div>
                    );
                },
            },
            {
                accessorKey: "createDate",
                header: ({ column }) => (
                    <SortableHeader column={column} title="Créé le" />
                ),
                sortingFn: (rowA, rowB) =>
                    parseOdooDateMs(rowA.original.createDate) -
                    parseOdooDateMs(rowB.original.createDate),
                cell: ({ row }) => (
                    <span className="font-mono text-[10px] text-muted-foreground whitespace-nowrap">
                        {formatOdooDate(row.original.createDate)}
                    </span>
                ),
            },
            {
                accessorKey: "cost",
                header: ({ column }) => (
                    <SortableHeader column={column} title="Coût" align="right" />
                ),
                cell: ({ row }) => (
                    <div className="text-right font-mono text-muted-foreground">
                        {formatUsd(row.original.cost)}
                    </div>
                ),
            },
            {
                accessorKey: "currentPrice",
                header: ({ column }) => (
                    <SortableHeader column={column} title="Prix Actuel" align="right" />
                ),
                cell: ({ row }) => (
                    <div className="text-right font-mono">
                        {formatUsd(row.original.currentPrice * 1.25)}
                    </div>
                ),
            },
            {
                accessorKey: "totalStock",
                header: ({ column }) => (
                    <SortableHeader column={column} title="Stock" align="right" />
                ),
                cell: ({ row }) => (
                    <div className="text-right font-mono font-semibold">
                        {row.original.totalStock}
                    </div>
                ),
            },
            {
                accessorKey: "promo_price",
                header: ({ column }) => (
                    <SortableHeader column={column} title="Nouveau Prix Promo ($)" />
                ),
                cell: ({ row, table }) => {
                    const item = row.original;
                    const meta = table.options.meta as unknown as SelectedTableMeta;
                    const draftValue =
                        meta.priceDrafts[item.id] ?? String(item.promo_price);
                    const isDirty = Number(draftValue) !== item.promo_price;

                    return (
                        <div className="flex items-center gap-1.5">
                            <input
                                type="number"
                                step="0.01"
                                min={0}
                                value={draftValue}
                                onChange={(e) => meta.onDraftChange(item.id, e.target.value)}
                                className="h-7 w-24 rounded border border-border bg-background px-2 text-[11px] font-mono focus:outline-none focus:ring-1 focus:ring-ring"
                            />
                            <Button
                                size="sm"
                                variant={isDirty ? "default" : "outline"}
                                disabled={meta.savingItemId === item.id}
                                onClick={() => meta.onSavePrice(item)}
                                className="h-7 px-2 text-[10px] gap-1"
                            >
                                <Save className="w-3 h-3" />
                                {meta.savingItemId === item.id ? "..." : "OK"}
                            </Button>
                        </div>
                    );
                },
            },
            {
                id: "actions",
                header: () => (
                    <div className="text-right text-[10px] font-bold text-white uppercase tracking-wider">
                        Actions
                    </div>
                ),
                cell: ({ row, table }) => {
                    const item = row.original;
                    const meta = table.options.meta as unknown as SelectedTableMeta;
                    return (
                        <div className="text-right">
                            <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => meta.onRemoveItem(item)}
                                className="h-6 w-6 p-0 text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                                title="Retirer de la promo"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                        </div>
                    );
                },
            },
        ],
        []
    );

    const tableMeta: SelectedTableMeta = {
        priceDrafts,
        savingItemId,
        onDraftChange,
        onSavePrice,
        onRemoveItem,
    };

    const table = useReactTable({
        data: filteredItems,
        columns,
        state: { sorting },
        onSortingChange: setSorting,
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel(),
        meta: tableMeta as unknown as TableMeta<SelectedPromoItemView>
    });

    return (
        <div className="space-y-3">
            {items.length > 0 && (
                <div className="flex items-center justify-between gap-2">
                    <div className="relative w-full sm:w-64">
                        <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                            type="text"
                            value={localSearch}
                            onChange={(e) => setLocalSearch(e.target.value)}
                            placeholder="Filtrer dans la promo (HS, couleur)..."
                            className="h-7 w-full rounded-md border border-border bg-card pl-8 pr-3 text-[11px] focus:outline-none focus:ring-1 focus:ring-ring"
                        />
                    </div>
                    <span className="text-[11px] text-muted-foreground font-mono">
                        {filteredItems.length} / {items.length} article(s)
                    </span>
                </div>
            )}

            <div className="rounded-lg border border-border/60 bg-card overflow-hidden shadow-2xs">
                <Table className="text-[11px]">
                    <TableHeader className="bg-slate-900 text-white">
                        {table.getHeaderGroups().map((hg) => (
                            <TableRow key={hg.id} className="hover:bg-slate-900 border-none">
                                {hg.headers.map((header) => (
                                    <TableHead key={header.id} className="py-2 px-3 text-white">
                                        {header.isPlaceholder
                                            ? null
                                            : flexRender(
                                                header.column.columnDef.header,
                                                header.getContext()
                                            )}
                                    </TableHead>
                                ))}
                            </TableRow>
                        ))}
                    </TableHeader>
                    <TableBody>
                        {table.getRowModel().rows.length === 0 ? (
                            <TableRow>
                                <TableCell
                                    colSpan={columns.length}
                                    className="py-8 text-center text-muted-foreground"
                                >
                                    {items.length === 0
                                        ? "Aucun code HS dans cette promotion. Ajoutez-en depuis l'onglet Catalogue Odoo."
                                        : "Aucun article ne correspond à votre filtre."}
                                </TableCell>
                            </TableRow>
                        ) : (
                            table.getRowModel().rows.map((row) => (
                                <TableRow key={row.id} className="hover:bg-muted/40">
                                    {row.getVisibleCells().map((cell) => (
                                        <TableCell key={cell.id} className="py-2 px-3">
                                            {flexRender(
                                                cell.column.columnDef.cell,
                                                cell.getContext()
                                            )}
                                        </TableCell>
                                    ))}
                                </TableRow>
                            ))
                        )}
                    </TableBody>
                </Table>
            </div>
        </div>
    );
}