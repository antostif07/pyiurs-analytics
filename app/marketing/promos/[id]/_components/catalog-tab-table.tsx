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
    Check,
    ChevronLeft,
    ChevronRight,
    Plus,
    RotateCcw,
    Search,
} from "lucide-react";
import ProductImage from "@/components/new-ui/ProductImage";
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
import {
    SortableHeader,
    formatOdooDate,
    formatUsd,
    parseOdooDateMs,
    toDateInputValue,
} from "./types";
import { CatalogFilterOptions, CatalogHsRow } from "../../_lib/types";

interface CatalogTableMeta {
    selectedHsSet: Set<string>;
    addingHs: string | null;
    onAddToPromo: (row: CatalogHsRow) => void;
}

interface CatalogTabTableProps {
    rows: CatalogHsRow[];
    filterOptions: CatalogFilterOptions;
    loading: boolean;
    selectedHsSet: Set<string>;
    addingHs: string | null;
    onAddToPromo: (row: CatalogHsRow) => void;
}

export default function CatalogTabTable({
    rows,
    filterOptions,
    loading,
    selectedHsSet,
    addingHs,
    onAddToPromo,
}: CatalogTabTableProps) {
    const [sorting, setSorting] = useState<SortingState>([]);
    const [pagination, setPagination] = useState<PaginationState>({
        pageIndex: 0,
        pageSize: 15,
    });

    // Filtres sur toutes les colonnes
    const [search, setSearch] = useState("");
    const [shopFilter, setShopFilter] = useState("all");
    const [segmentFilter, setSegmentFilter] = useState("all");
    const [categoryFilter, setCategoryFilter] = useState("all");
    const [brandFilter, setBrandFilter] = useState("all");
    const [promoStatusFilter, setPromoStatusFilter] = useState<
        "all" | "added" | "not_added"
    >("all");
    const [dateFrom, setDateFrom] = useState("");
    const [dateTo, setDateTo] = useState("");
    const [costMin, setCostMin] = useState("");
    const [costMax, setCostMax] = useState("");
    const [priceMin, setPriceMin] = useState("");
    const [priceMax, setPriceMax] = useState("");
    const [stockMin, setStockMin] = useState("");
    const [stockMax, setStockMax] = useState("");

    const filteredRows = useMemo(() => {
        const q = search.trim().toLowerCase();
        const minC = costMin !== "" ? Number(costMin) : null;
        const maxC = costMax !== "" ? Number(costMax) : null;
        const minP = priceMin !== "" ? Number(priceMin) : null;
        const maxP = priceMax !== "" ? Number(priceMax) : null;
        const minS = stockMin !== "" ? Number(stockMin) : null;
        const maxS = stockMax !== "" ? Number(stockMax) : null;

        const list: CatalogHsRow[] = [];

        for (const r of rows) {
            const effectiveStock =
                shopFilter === "all" ? r.totalStock : (r.stockByShop[shopFilter] ?? 0);

            if (effectiveStock <= 0) continue;

            if (segmentFilter !== "all") {
                const segs = r.segment.split(",").map((s) => s.trim());
                if (!segs.includes(segmentFilter)) continue;
            }
            if (categoryFilter !== "all" && r.category !== categoryFilter) continue;
            if (brandFilter !== "all") {
                const brs = r.brand.split(",").map((b) => b.trim());
                if (!brs.includes(brandFilter)) continue;
            }

            if (promoStatusFilter === "added" && !selectedHsSet.has(r.hs_code))
                continue;
            if (promoStatusFilter === "not_added" && selectedHsSet.has(r.hs_code))
                continue;

            if (dateFrom || dateTo) {
                const dStr = toDateInputValue(r.createDate);
                if (!dStr) continue;
                if (dateFrom && dStr < dateFrom) continue;
                if (dateTo && dStr > dateTo) continue;
            }

            if (minC !== null && r.cost < minC) continue;
            if (maxC !== null && r.cost > maxC) continue;
            if (minP !== null && r.displayPrice < minP) continue;
            if (maxP !== null && r.displayPrice > maxP) continue;
            if (minS !== null && effectiveStock < minS) continue;
            if (maxS !== null && effectiveStock > maxS) continue;

            if (q) {
                const haystack =
                    `${r.hs_code} ${r.color} ${r.category} ${r.segment} ${r.brand} ${r.productNames}`.toLowerCase();
                if (!haystack.includes(q)) continue;
            }

            list.push(
                shopFilter === "all" ? r : { ...r, totalStock: effectiveStock }
            );
        }

        return list;
    }, [
        rows,
        search,
        shopFilter,
        segmentFilter,
        categoryFilter,
        brandFilter,
        promoStatusFilter,
        dateFrom,
        dateTo,
        costMin,
        costMax,
        priceMin,
        priceMax,
        stockMin,
        stockMax,
        selectedHsSet,
    ]);

    const hasActiveFilters =
        search !== "" ||
        shopFilter !== "all" ||
        segmentFilter !== "all" ||
        categoryFilter !== "all" ||
        brandFilter !== "all" ||
        promoStatusFilter !== "all" ||
        dateFrom !== "" ||
        dateTo !== "" ||
        costMin !== "" ||
        costMax !== "" ||
        priceMin !== "" ||
        priceMax !== "" ||
        stockMin !== "" ||
        stockMax !== "";

    const resetFilters = () => {
        setSearch("");
        setShopFilter("all");
        setSegmentFilter("all");
        setCategoryFilter("all");
        setBrandFilter("all");
        setPromoStatusFilter("all");
        setDateFrom("");
        setDateTo("");
        setCostMin("");
        setCostMax("");
        setPriceMin("");
        setPriceMax("");
        setStockMin("");
        setStockMax("");
        setPagination((p) => ({ ...p, pageIndex: 0 }));
    };

    const columns = useMemo<ColumnDef<CatalogHsRow>[]>(
        () => [
            {
                accessorKey: "hs_code",
                header: ({ column }) => (
                    <SortableHeader column={column} title="Article (HS Code & Couleur)" />
                ),
                cell: ({ row }) => {
                    const r = row.original;
                    return (
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 shrink-0 rounded overflow-hidden border border-border/50">
                                <ProductImage
                                    src={r.imageUrl}
                                    alt={`${r.hs_code} ${r.color}`}
                                />
                            </div>
                            <div>
                                <div className="font-mono font-semibold text-foreground">
                                    {r.hs_code}
                                </div>
                                <div className="text-[10px] text-sky-600 dark:text-sky-400 font-medium">
                                    {r.color || "Couleur non spécifiée"} • {r.variantCount} var.
                                </div>
                            </div>
                        </div>
                    );
                },
            },
            {
                accessorKey: "category",
                header: ({ column }) => (
                    <SortableHeader column={column} title="Catégorie / Segment / Marque" />
                ),
                cell: ({ row }) => {
                    const r = row.original;
                    return (
                        <div>
                            <div className="font-medium text-foreground">
                                {r.category || "—"}
                            </div>
                            <div className="text-[10px] text-muted-foreground flex items-center gap-1.5">
                                {r.segment && (
                                    <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                                        {r.segment}
                                    </span>
                                )}
                                {r.segment && r.brand !== "—" && <span>•</span>}
                                <span>{r.brand}</span>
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
                accessorKey: "oldPrice",
                header: ({ column }) => (
                    <SortableHeader column={column} title="Ancien Prix" align="right" />
                ),
                cell: ({ row }) => (
                    <div className="text-right font-mono text-muted-foreground">
                        {row.original.oldPrice > 0 ? (
                            <span className="line-through">
                                {formatUsd(row.original.oldPrice)}
                            </span>
                        ) : (
                            "—"
                        )}
                    </div>
                ),
            },
            {
                accessorKey: "displayPrice",
                header: ({ column }) => (
                    <SortableHeader column={column} title="Prix Actuel" align="right" />
                ),
                cell: ({ row }) => (
                    <div className="text-right font-mono font-semibold text-foreground">
                        {formatUsd(row.original.displayPrice)}
                    </div>
                ),
            },
            {
                accessorKey: "totalStock",
                header: ({ column }) => (
                    <SortableHeader column={column} title="Stock Total" align="right" />
                ),
                cell: ({ row }) => (
                    <div className="text-right">
                        <span className="inline-block px-2 py-0.5 rounded-full font-mono font-bold text-[10px] bg-emerald-500/15 text-emerald-600">
                            {row.original.totalStock}
                        </span>
                    </div>
                ),
            },
            {
                id: "actions",
                header: () => (
                    <div className="text-right text-[10px] font-bold text-white uppercase tracking-wider">
                        Action
                    </div>
                ),
                cell: ({ row, table }) => {
                    const r = row.original;
                    const meta = table.options.meta as unknown as CatalogTableMeta;
                    const alreadyAdded = meta.selectedHsSet.has(r.hs_code);
                    return (
                        <div className="text-right">
                            {alreadyAdded ? (
                                <Badge variant="secondary" className="gap-1 text-[10px]">
                                    <Check className="w-3 h-3 text-emerald-600" /> Ajouté
                                </Badge>
                            ) : (
                                <Button
                                    size="sm"
                                    disabled={meta.addingHs === r.hs_code}
                                    onClick={() => meta.onAddToPromo(r)}
                                    className="h-6 px-2.5 text-[11px] gap-1 bg-indigo-600 hover:bg-indigo-700"
                                >
                                    <Plus className="w-3 h-3" />
                                    {meta.addingHs === r.hs_code ? "..." : "Ajouter"}
                                </Button>
                            )}
                        </div>
                    );
                },
            },
        ],
        []
    );

    const tableMeta: CatalogTableMeta = {
        selectedHsSet,
        addingHs,
        onAddToPromo,
    };

    const table = useReactTable({
        data: filteredRows,
        columns,
        state: { sorting, pagination },
        onSortingChange: (updater) => {
            setSorting(updater);
            setPagination((p) => ({ ...p, pageIndex: 0 }));
        },
        onPaginationChange: setPagination,
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        meta: tableMeta as unknown as TableMeta<CatalogHsRow>,
    });

    const pageCount = Math.max(1, table.getPageCount());

    return (
        <div className="space-y-3">
            <div className="rounded-lg border border-border/60 bg-card p-3 space-y-2.5 shadow-2xs">
                <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-[200px]">
                        <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => {
                                setSearch(e.target.value);
                                setPagination((p) => ({ ...p, pageIndex: 0 }));
                            }}
                            placeholder="HS Code, nom produit, couleur..."
                            className="h-7 w-full rounded-md border border-border bg-background pl-8 pr-3 text-[11px] focus:outline-none focus:ring-1 focus:ring-ring"
                        />
                    </div>

                    <select
                        value={segmentFilter}
                        onChange={(e) => {
                            setSegmentFilter(e.target.value);
                            setPagination((p) => ({ ...p, pageIndex: 0 }));
                        }}
                        className="h-7 rounded-md border border-border bg-background px-2 text-[11px]"
                    >
                        <option value="all">Tous segments</option>
                        {filterOptions.segments.map((s) => (
                            <option key={s} value={s}>
                                {s}
                            </option>
                        ))}
                    </select>

                    <select
                        value={categoryFilter}
                        onChange={(e) => {
                            setCategoryFilter(e.target.value);
                            setPagination((p) => ({ ...p, pageIndex: 0 }));
                        }}
                        className="h-7 max-w-[180px] rounded-md border border-border bg-background px-2 text-[11px]"
                    >
                        <option value="all">Toutes catégories</option>
                        {filterOptions.categories.map((c) => (
                            <option key={c} value={c}>
                                {c}
                            </option>
                        ))}
                    </select>

                    <select
                        value={brandFilter}
                        onChange={(e) => {
                            setBrandFilter(e.target.value);
                            setPagination((p) => ({ ...p, pageIndex: 0 }));
                        }}
                        className="h-7 max-w-[160px] rounded-md border border-border bg-background px-2 text-[11px]"
                    >
                        <option value="all">Toutes marques</option>
                        {filterOptions.brands.map((b) => (
                            <option key={b} value={b}>
                                {b}
                            </option>
                        ))}
                    </select>

                    <select
                        value={shopFilter}
                        onChange={(e) => {
                            setShopFilter(e.target.value);
                            setPagination((p) => ({ ...p, pageIndex: 0 }));
                        }}
                        className="h-7 rounded-md border border-border bg-background px-2 text-[11px]"
                    >
                        <option value="all">Toutes boutiques</option>
                        {filterOptions.shops.map((s) => (
                            <option key={s.id} value={s.name}>
                                {s.name}
                            </option>
                        ))}
                    </select>

                    <select
                        value={promoStatusFilter}
                        onChange={(e) => {
                            setPromoStatusFilter(
                                e.target.value as "all" | "added" | "not_added"
                            );
                            setPagination((p) => ({ ...p, pageIndex: 0 }));
                        }}
                        className="h-7 rounded-md border border-border bg-background px-2 text-[11px]"
                    >
                        <option value="all">Statut : Tous</option>
                        <option value="not_added">Non ajoutés</option>
                        <option value="added">Déjà ajoutés</option>
                    </select>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/40 text-[10px]">
                    <div className="flex flex-wrap items-center gap-3">
                        <div className="flex items-center gap-1">
                            <span className="text-muted-foreground font-medium">Créé :</span>
                            <input
                                type="date"
                                value={dateFrom}
                                onChange={(e) => {
                                    setDateFrom(e.target.value);
                                    setPagination((p) => ({ ...p, pageIndex: 0 }));
                                }}
                                className="h-6 rounded border border-border bg-background px-1.5 text-[10px] font-mono"
                            />
                            <span>→</span>
                            <input
                                type="date"
                                value={dateTo}
                                onChange={(e) => {
                                    setDateTo(e.target.value);
                                    setPagination((p) => ({ ...p, pageIndex: 0 }));
                                }}
                                className="h-6 rounded border border-border bg-background px-1.5 text-[10px] font-mono"
                            />
                        </div>

                        <div className="flex items-center gap-1">
                            <span className="text-muted-foreground font-medium">Coût $ :</span>
                            <input
                                type="number"
                                placeholder="Min"
                                value={costMin}
                                onChange={(e) => {
                                    setCostMin(e.target.value);
                                    setPagination((p) => ({ ...p, pageIndex: 0 }));
                                }}
                                className="h-6 w-14 rounded border border-border bg-background px-1.5 text-[10px] font-mono"
                            />
                            <input
                                type="number"
                                placeholder="Max"
                                value={costMax}
                                onChange={(e) => {
                                    setCostMax(e.target.value);
                                    setPagination((p) => ({ ...p, pageIndex: 0 }));
                                }}
                                className="h-6 w-14 rounded border border-border bg-background px-1.5 text-[10px] font-mono"
                            />
                        </div>

                        <div className="flex items-center gap-1">
                            <span className="text-muted-foreground font-medium">Prix $ :</span>
                            <input
                                type="number"
                                placeholder="Min"
                                value={priceMin}
                                onChange={(e) => {
                                    setPriceMin(e.target.value);
                                    setPagination((p) => ({ ...p, pageIndex: 0 }));
                                }}
                                className="h-6 w-14 rounded border border-border bg-background px-1.5 text-[10px] font-mono"
                            />
                            <input
                                type="number"
                                placeholder="Max"
                                value={priceMax}
                                onChange={(e) => {
                                    setPriceMax(e.target.value);
                                    setPagination((p) => ({ ...p, pageIndex: 0 }));
                                }}
                                className="h-6 w-14 rounded border border-border bg-background px-1.5 text-[10px] font-mono"
                            />
                        </div>

                        <div className="flex items-center gap-1">
                            <span className="text-muted-foreground font-medium">Stock :</span>
                            <input
                                type="number"
                                placeholder="Min"
                                value={stockMin}
                                onChange={(e) => {
                                    setStockMin(e.target.value);
                                    setPagination((p) => ({ ...p, pageIndex: 0 }));
                                }}
                                className="h-6 w-14 rounded border border-border bg-background px-1.5 text-[10px] font-mono"
                            />
                            <input
                                type="number"
                                placeholder="Max"
                                value={stockMax}
                                onChange={(e) => {
                                    setStockMax(e.target.value);
                                    setPagination((p) => ({ ...p, pageIndex: 0 }));
                                }}
                                className="h-6 w-14 rounded border border-border bg-background px-1.5 text-[10px] font-mono"
                            />
                        </div>

                        {hasActiveFilters && (
                            <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={resetFilters}
                                className="h-6 px-2 text-[10px] gap-1 text-rose-600"
                            >
                                <RotateCcw className="w-3 h-3" /> Reset
                            </Button>
                        )}
                    </div>

                    <div className="flex items-center gap-1.5 ml-auto">
                        <select
                            value={pagination.pageSize}
                            onChange={(e) =>
                                setPagination({ pageIndex: 0, pageSize: Number(e.target.value) })
                            }
                            className="h-6 rounded border border-border bg-background px-1.5 text-[10px] font-mono"
                        >
                            {[15, 30, 50, 100].map((sz) => (
                                <option key={sz} value={sz}>
                                    {sz} / page
                                </option>
                            ))}
                        </select>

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
                            Page {pagination.pageIndex + 1} / {pageCount} (
                            {filteredRows.length} réf.)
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
                        {loading ? (
                            <TableRow>
                                <TableCell
                                    colSpan={columns.length}
                                    className="py-10 text-center text-muted-foreground"
                                >
                                    Chargement du catalogue Odoo en cours (mis en cache
                                    automatiquement)...
                                </TableCell>
                            </TableRow>
                        ) : table.getRowModel().rows.length === 0 ? (
                            <TableRow>
                                <TableCell
                                    colSpan={columns.length}
                                    className="py-8 text-center text-muted-foreground"
                                >
                                    Aucun article trouvé pour ces filtres.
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