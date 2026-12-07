"use client";

import { useMemo, useState } from "react";
import {
    flexRender,
    getCoreRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    useReactTable,
    type ColumnDef,
    type PaginationState,
    type SortingState,
    type TableMeta,
} from "@tanstack/react-table";
import {
    ChevronLeft,
    ChevronRight,
    RotateCcw,
    Save,
    Search,
    Trash2,
    X,
} from "lucide-react";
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
    toDateInputValue,
    type SelectedPromoItemView,
} from "./types";

interface SelectedTableMeta {
    priceDrafts: Record<string, string>;
    ceoDrafts: Record<string, string>;
    savingItemId: string | null;
    savingCeoItemId: string | null;
    onDraftChange: (itemId: string, value: string) => void;
    onCeoDraftChange: (itemId: string, value: string) => void;
    onSavePrice: (item: SelectedPromoItemView) => void;
    onSaveCeoPrice: (item: SelectedPromoItemView, forceNull?: boolean) => void;
    onRemoveItem: (item: SelectedPromoItemView) => void;
}

interface PromoItemsTabTableProps {
    items: SelectedPromoItemView[];
    priceDrafts: Record<string, string>;
    ceoDrafts: Record<string, string>;
    savingItemId: string | null;
    savingCeoItemId: string | null;
    onDraftChange: (itemId: string, value: string) => void;
    onCeoDraftChange: (itemId: string, value: string) => void;
    onSavePrice: (item: SelectedPromoItemView) => void;
    onSaveCeoPrice: (item: SelectedPromoItemView, forceNull?: boolean) => void;
    onRemoveItem: (item: SelectedPromoItemView) => void;
}

export default function PromoItemsTabTable({
    items,
    priceDrafts,
    ceoDrafts,
    savingItemId,
    savingCeoItemId,
    onDraftChange,
    onCeoDraftChange,
    onSavePrice,
    onSaveCeoPrice,
    onRemoveItem,
}: PromoItemsTabTableProps) {
    const [sorting, setSorting] = useState<SortingState>([]);
    const [pagination, setPagination] = useState<PaginationState>({
        pageIndex: 0,
        pageSize: 20,
    });

    // Filtres sur toutes les colonnes
    const [search, setSearch] = useState("");
    const [ceoFilter, setCeoFilter] = useState<"all" | "validated" | "pending">(
        "all"
    );
    const [dateFrom, setDateFrom] = useState("");
    const [dateTo, setDateTo] = useState("");
    const [costMin, setCostMin] = useState("");
    const [costMax, setCostMax] = useState("");
    const [priceMin, setPriceMin] = useState("");
    const [priceMax, setPriceMax] = useState("");
    const [promoMin, setPromoMin] = useState("");
    const [promoMax, setPromoMax] = useState("");
    const [stockMin, setStockMin] = useState("");
    const [stockMax, setStockMax] = useState("");

    const filteredItems = useMemo(() => {
        const q = search.trim().toLowerCase();
        const minC = costMin !== "" ? Number(costMin) : null;
        const maxC = costMax !== "" ? Number(costMax) : null;
        const minP = priceMin !== "" ? Number(priceMin) : null;
        const maxP = priceMax !== "" ? Number(priceMax) : null;
        const minPr = promoMin !== "" ? Number(promoMin) : null;
        const maxPr = promoMax !== "" ? Number(promoMax) : null;
        const minS = stockMin !== "" ? Number(stockMin) : null;
        const maxS = stockMax !== "" ? Number(stockMax) : null;

        return items.filter((it) => {
            if (q) {
                const hay =
                    `${it.hs_code} ${it.color} ${it.category} ${it.segment} ${it.brand}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            if (ceoFilter === "validated" && it.ceo_validated_price === null)
                return false;
            if (ceoFilter === "pending" && it.ceo_validated_price !== null)
                return false;

            if (dateFrom || dateTo) {
                const dStr = toDateInputValue(it.createDate);
                if (!dStr) return false;
                if (dateFrom && dStr < dateFrom) return false;
                if (dateTo && dStr > dateTo) return false;
            }

            const effectivePrice = it.ceo_validated_price ?? it.promo_price;

            if (minC !== null && it.cost < minC) return false;
            if (maxC !== null && it.cost > maxC) return false;
            if (minP !== null && it.displayPrice < minP) return false;
            if (maxP !== null && it.displayPrice > maxP) return false;
            if (minPr !== null && effectivePrice < minPr) return false;
            if (maxPr !== null && effectivePrice > maxPr) return false;
            if (minS !== null && it.totalStock < minS) return false;
            if (maxS !== null && it.totalStock > maxS) return false;
            return true;
        });
    }, [
        items,
        search,
        ceoFilter,
        dateFrom,
        dateTo,
        costMin,
        costMax,
        priceMin,
        priceMax,
        promoMin,
        promoMax,
        stockMin,
        stockMax,
    ]);

    const hasActiveFilters =
        search !== "" ||
        ceoFilter !== "all" ||
        dateFrom !== "" ||
        dateTo !== "" ||
        costMin !== "" ||
        costMax !== "" ||
        priceMin !== "" ||
        priceMax !== "" ||
        promoMin !== "" ||
        promoMax !== "" ||
        stockMin !== "" ||
        stockMax !== "";

    const resetFilters = () => {
        setSearch("");
        setCeoFilter("all");
        setDateFrom("");
        setDateTo("");
        setCostMin("");
        setCostMax("");
        setPriceMin("");
        setPriceMax("");
        setPromoMin("");
        setPromoMax("");
        setStockMin("");
        setStockMax("");
        setPagination((p) => ({ ...p, pageIndex: 0 }));
    };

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
                                    {item.color || "Toutes couleurs"} • {item.variantCount} prod.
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
                accessorKey: "displayPrice",
                header: ({ column }) => (
                    <SortableHeader column={column} title="Prix Actuel" align="right" />
                ),
                cell: ({ row }) => (
                    <div className="text-right font-mono">
                        {formatUsd(row.original.displayPrice)}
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
                    <SortableHeader column={column} title="Prix Marketing ($)" />
                ),
                cell: ({ row, table }) => {
                    const item = row.original;
                    const meta = table.options.meta as unknown as SelectedTableMeta;
                    const draftValue =
                        meta.priceDrafts[item.id] ?? String(item.promo_price);
                    const isDirty = Number(draftValue) !== item.promo_price;
                    const isFallbackActive = item.ceo_validated_price === null;

                    return (
                        <div className="space-y-0.5">
                            <div className="flex items-center gap-1">
                                <input
                                    type="number"
                                    step="0.01"
                                    min={0}
                                    value={draftValue}
                                    onChange={(e) => meta.onDraftChange(item.id, e.target.value)}
                                    className={`h-7 w-20 rounded border px-2 text-[11px] font-mono focus:outline-none focus:ring-1 focus:ring-ring ${isFallbackActive
                                        ? "border-indigo-400/70 bg-background"
                                        : "border-border bg-muted/40 text-muted-foreground"
                                        }`}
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
                            {isFallbackActive && (
                                <div className="text-[9px] text-indigo-600 dark:text-indigo-400 font-medium">
                                    Appliqué à l&apos;export
                                </div>
                            )}
                        </div>
                    );
                },
            },
            {
                accessorKey: "ceo_validated_price",
                header: ({ column }) => (
                    <SortableHeader column={column} title="Prix Validé (CEO) ($)" />
                ),
                sortingFn: (rowA, rowB) => {
                    const a = rowA.original.ceo_validated_price ?? -1;
                    const b = rowB.original.ceo_validated_price ?? -1;
                    return a - b;
                },
                cell: ({ row, table }) => {
                    const item = row.original;
                    const meta = table.options.meta as unknown as SelectedTableMeta;
                    const savedStr =
                        item.ceo_validated_price !== null
                            ? String(item.ceo_validated_price)
                            : "";
                    const draftValue = meta.ceoDrafts[item.id] ?? savedStr;
                    const isDirty = draftValue !== savedStr;
                    const isValidated = item.ceo_validated_price !== null;

                    return (
                        <div className="space-y-0.5">
                            <div className="flex items-center gap-1">
                                <input
                                    type="number"
                                    step="0.01"
                                    min={0}
                                    placeholder="—"
                                    value={draftValue}
                                    onChange={(e) =>
                                        meta.onCeoDraftChange(item.id, e.target.value)
                                    }
                                    className={`h-7 w-20 rounded border px-2 text-[11px] font-mono focus:outline-none focus:ring-1 focus:ring-ring ${isValidated
                                        ? "border-emerald-500/70 bg-emerald-50/40 dark:bg-emerald-950/20 font-semibold"
                                        : "border-border bg-background"
                                        }`}
                                />
                                <Button
                                    size="sm"
                                    variant={isDirty ? "default" : "outline"}
                                    disabled={meta.savingCeoItemId === item.id}
                                    onClick={() => meta.onSaveCeoPrice(item)}
                                    className="h-7 px-2 text-[10px] gap-1"
                                >
                                    <Save className="w-3 h-3" />
                                    {meta.savingCeoItemId === item.id ? "..." : "OK"}
                                </Button>
                                {isValidated && (
                                    <Button
                                        size="sm"
                                        variant="ghost"
                                        disabled={meta.savingCeoItemId === item.id}
                                        onClick={() => meta.onSaveCeoPrice(item, true)}
                                        className="h-7 w-6 p-0 text-muted-foreground hover:text-rose-600"
                                        title="Réinitialiser (revenir au prix marketing)"
                                    >
                                        <X className="w-3 h-3" />
                                    </Button>
                                )}
                            </div>
                            {isValidated && (
                                <div className="text-[9px] text-emerald-600 dark:text-emerald-400 font-semibold">
                                    Prioritaire à l&apos;export
                                </div>
                            )}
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
        ceoDrafts,
        savingItemId,
        savingCeoItemId,
        onDraftChange,
        onCeoDraftChange,
        onSavePrice,
        onSaveCeoPrice,
        onRemoveItem,
    };

    const table = useReactTable({
        data: filteredItems,
        columns,
        state: { sorting, pagination },
        onSortingChange: setSorting,
        onPaginationChange: setPagination,
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        meta: tableMeta as unknown as TableMeta<SelectedPromoItemView>,
    });

    const pageCount = Math.max(1, table.getPageCount());

    return (
        <div className="space-y-3">
            {items.length > 0 && (
                <div className="rounded-lg border border-border/60 bg-card p-3 space-y-2 shadow-2xs text-[10px]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                            <div className="relative w-full sm:w-56">
                                <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    value={search}
                                    onChange={(e) => {
                                        setSearch(e.target.value);
                                        setPagination((p) => ({ ...p, pageIndex: 0 }));
                                    }}
                                    placeholder="HS Code, couleur, catégorie..."
                                    className="h-7 w-full rounded-md border border-border bg-background pl-8 pr-3 text-[11px]"
                                />
                            </div>

                            <select
                                value={ceoFilter}
                                onChange={(e) => {
                                    setCeoFilter(
                                        e.target.value as "all" | "validated" | "pending"
                                    );
                                    setPagination((p) => ({ ...p, pageIndex: 0 }));
                                }}
                                className="h-7 rounded-md border border-border bg-background px-2 text-[11px]"
                            >
                                <option value="all">Validation CEO : Tous</option>
                                <option value="validated">Validés CEO</option>
                                <option value="pending">Non validés (Marketing)</option>
                            </select>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <div className="flex items-center gap-1">
                                <span className="text-muted-foreground">Créé :</span>
                                <input
                                    type="date"
                                    value={dateFrom}
                                    onChange={(e) => setDateFrom(e.target.value)}
                                    className="h-6 rounded border border-border bg-background px-1.5 font-mono"
                                />
                                <span>→</span>
                                <input
                                    type="date"
                                    value={dateTo}
                                    onChange={(e) => setDateTo(e.target.value)}
                                    className="h-6 rounded border border-border bg-background px-1.5 font-mono"
                                />
                            </div>

                            <div className="flex items-center gap-1">
                                <span className="text-muted-foreground">Coût :</span>
                                <input
                                    type="number"
                                    placeholder="Min"
                                    value={costMin}
                                    onChange={(e) => setCostMin(e.target.value)}
                                    className="h-6 w-12 rounded border border-border bg-background px-1 font-mono"
                                />
                                <input
                                    type="number"
                                    placeholder="Max"
                                    value={costMax}
                                    onChange={(e) => setCostMax(e.target.value)}
                                    className="h-6 w-12 rounded border border-border bg-background px-1 font-mono"
                                />
                            </div>

                            <div className="flex items-center gap-1">
                                <span className="text-muted-foreground">Actuel :</span>
                                <input
                                    type="number"
                                    placeholder="Min"
                                    value={priceMin}
                                    onChange={(e) => setPriceMin(e.target.value)}
                                    className="h-6 w-12 rounded border border-border bg-background px-1 font-mono"
                                />
                                <input
                                    type="number"
                                    placeholder="Max"
                                    value={priceMax}
                                    onChange={(e) => setPriceMax(e.target.value)}
                                    className="h-6 w-12 rounded border border-border bg-background px-1 font-mono"
                                />
                            </div>

                            <div className="flex items-center gap-1">
                                <span className="text-muted-foreground">Export :</span>
                                <input
                                    type="number"
                                    placeholder="Min"
                                    value={promoMin}
                                    onChange={(e) => setPromoMin(e.target.value)}
                                    className="h-6 w-12 rounded border border-border bg-background px-1 font-mono"
                                />
                                <input
                                    type="number"
                                    placeholder="Max"
                                    value={promoMax}
                                    onChange={(e) => setPromoMax(e.target.value)}
                                    className="h-6 w-12 rounded border border-border bg-background px-1 font-mono"
                                />
                            </div>

                            <div className="flex items-center gap-1">
                                <span className="text-muted-foreground">Stock :</span>
                                <input
                                    type="number"
                                    placeholder="Min"
                                    value={stockMin}
                                    onChange={(e) => setStockMin(e.target.value)}
                                    className="h-6 w-12 rounded border border-border bg-background px-1 font-mono"
                                />
                                <input
                                    type="number"
                                    placeholder="Max"
                                    value={stockMax}
                                    onChange={(e) => setStockMax(e.target.value)}
                                    className="h-6 w-12 rounded border border-border bg-background px-1 font-mono"
                                />
                            </div>

                            {hasActiveFilters && (
                                <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={resetFilters}
                                    className="h-6 px-2 text-[10px] text-rose-600 gap-1"
                                >
                                    <RotateCcw className="w-3 h-3" /> Reset
                                </Button>
                            )}

                            <div className="flex items-center gap-1">
                                <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={!table.getCanPreviousPage()}
                                    onClick={() => table.previousPage()}
                                    className="h-6 w-6 p-0"
                                >
                                    <ChevronLeft className="w-3.5 h-3.5" />
                                </Button>
                                <span className="font-mono px-1">
                                    {pagination.pageIndex + 1}/{pageCount} ({filteredItems.length})
                                </span>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={!table.getCanNextPage()}
                                    onClick={() => table.nextPage()}
                                    className="h-6 w-6 p-0"
                                >
                                    <ChevronRight className="w-3.5 h-3.5" />
                                </Button>
                            </div>
                        </div>
                    </div>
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
                                        : "Aucun article ne correspond à vos filtres."}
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