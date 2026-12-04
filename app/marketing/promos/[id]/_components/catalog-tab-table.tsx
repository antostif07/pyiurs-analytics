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
import type {
    CatalogFilterOptions,
    CatalogHsRow,
    CatalogPageResult,
} from "../../_lib/promo-odoo";
import {
    SortableHeader,
    formatOdooDate,
    formatUsd,
    parseOdooDateMs,
} from "./types";

interface CatalogTableMeta {
    selectedHsSet: Set<string>;
    addingHs: string | null;
    onAddToPromo: (row: CatalogHsRow) => void;
}

interface CatalogTabTableProps {
    catalog: CatalogPageResult;
    filterOptions: CatalogFilterOptions;
    loading: boolean;
    page: number;
    searchInput: string;
    shopId: string;
    categoryId: string;
    segment: string;
    hasActiveFilters: boolean;
    selectedHsSet: Set<string>;
    addingHs: string | null;
    onSearchInputChange: (val: string) => void;
    onSearchSubmit: (e: React.FormEvent) => void;
    onShopChange: (val: string) => void;
    onCategoryChange: (val: string) => void;
    onSegmentChange: (val: string) => void;
    onResetFilters: () => void;
    onPageChange: (nextPage: number) => void;
    onAddToPromo: (row: CatalogHsRow) => void;
    brandId: string;
    onBrandChange: (val: string) => void
}

export default function CatalogTabTable({
    catalog,
    filterOptions,
    loading,
    page,
    searchInput,
    shopId,
    categoryId,
    segment,
    hasActiveFilters,
    selectedHsSet,
    addingHs,
    onSearchInputChange,
    onSearchSubmit,
    onShopChange,
    onCategoryChange,
    onSegmentChange,
    onResetFilters,
    onPageChange,
    onAddToPromo,
    brandId,
    onBrandChange
}: CatalogTabTableProps) {
    const [sorting, setSorting] = useState<SortingState>([]);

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
                accessorKey: "currentPrice",
                header: ({ column }) => (
                    <SortableHeader column={column} title="Prix Actuel" align="right" />
                ),
                cell: ({ row }) => (
                    <div className="text-right font-mono font-semibold text-foreground">
                        {formatUsd(row.original.currentPrice * 1.25)}
                    </div>
                ),
            },
            {
                accessorKey: "totalStock",
                header: ({ column }) => (
                    <SortableHeader column={column} title="Stock Total" align="right" />
                ),
                cell: ({ row }) => {
                    const total = row.original.totalStock;
                    return (
                        <div className="text-right">
                            <span
                                className={`inline-block px-2 py-0.5 rounded-full font-mono font-bold text-[10px] ${total <= 0
                                    ? "bg-rose-500/15 text-rose-600"
                                    : "bg-emerald-500/15 text-emerald-600"
                                    }`}
                            >
                                {total}
                            </span>
                        </div>
                    );
                },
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
        data: catalog.rows,
        columns,
        state: { sorting },
        onSortingChange: setSorting,
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel(),
        meta: tableMeta as unknown as TableMeta<CatalogHsRow>,

    });

    return (
        <div className="space-y-3">
            {/* Barre de filtres & pagination */}
            <div className="flex flex-wrap items-center justify-between gap-2">
                <form
                    onSubmit={onSearchSubmit}
                    className="flex items-center gap-1.5 w-full sm:w-auto"
                >
                    <div className="relative flex-1 sm:w-64">
                        <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                            type="text"
                            value={searchInput}
                            onChange={(e) => onSearchInputChange(e.target.value)}
                            placeholder="Rechercher HS Code ou nom..."
                            className="h-7 w-full rounded-md border border-border bg-card pl-8 pr-3 text-[11px] focus:outline-none focus:ring-1 focus:ring-ring"
                        />
                    </div>
                    <Button
                        type="submit"
                        size="sm"
                        variant="secondary"
                        className="h-7 px-2.5 text-[11px]"
                    >
                        Chercher
                    </Button>
                </form>

                <div className="flex flex-wrap items-center gap-2">
                    <select
                        value={segment}
                        onChange={(e) => onSegmentChange(e.target.value)}
                        className="h-7 rounded-md border border-border bg-card px-2 text-[11px] focus:outline-none focus:ring-1 focus:ring-ring"
                    >
                        <option value="all">Tous les segments</option>
                        {filterOptions.segments.map((seg) => (
                            <option key={seg.value} value={seg.value}>
                                {seg.label}
                            </option>
                        ))}
                    </select>

                    <select
                        value={categoryId}
                        onChange={(e) => onCategoryChange(e.target.value)}
                        className="h-7 max-w-[210px] rounded-md border border-border bg-card px-2 text-[11px] focus:outline-none focus:ring-1 focus:ring-ring"
                    >
                        <option value="all">Toutes les catégories</option>
                        {filterOptions.categories.map((cat) => (
                            <option key={cat.id} value={String(cat.id)}>
                                {cat.label}
                            </option>
                        ))}
                    </select>

                    <select
                        value={shopId}
                        onChange={(e) => onShopChange(e.target.value)}
                        className="h-7 rounded-md border border-border bg-card px-2 text-[11px] focus:outline-none focus:ring-1 focus:ring-ring"
                    >
                        <option value="all">Toutes les boutiques</option>
                        {filterOptions.shops.map((s) => (
                            <option key={s.id} value={s.id}>
                                {s.name}
                            </option>
                        ))}
                    </select>

                    <select
                        value={brandId}
                        onChange={(e) => onBrandChange(e.target.value)}
                        className="h-7 max-w-[180px] rounded-md border border-border bg-card px-2 text-[11px] focus:outline-none focus:ring-1 focus:ring-ring"
                    >
                        <option value="all">Toutes les marques</option>
                        {filterOptions.brands.map((b) => (
                            <option key={b.id} value={String(b.id)}>
                                {b.label}
                            </option>
                        ))}
                    </select>

                    {hasActiveFilters && (
                        <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={onResetFilters}
                            className="h-7 px-2 text-[11px] gap-1 text-muted-foreground"
                            title="Réinitialiser les filtres"
                        >
                            <RotateCcw className="w-3 h-3" /> Reset
                        </Button>
                    )}

                    <div className="flex items-center gap-1 ml-auto">
                        <Button
                            size="sm"
                            variant="outline"
                            disabled={page <= 1 || loading}
                            onClick={() => onPageChange(page - 1)}
                            className="h-7 w-7 p-0"
                        >
                            <ChevronLeft className="w-3.5 h-3.5" />
                        </Button>
                        <span className="text-[11px] font-mono px-1.5">
                            Page {page} / {Math.max(1, catalog.totalPages)} (
                            {catalog.totalHsCodes} HS)
                        </span>
                        <Button
                            size="sm"
                            variant="outline"
                            disabled={!catalog.hasNext || loading}
                            onClick={() => onPageChange(page + 1)}
                            className="h-7 w-7 p-0"
                        >
                            <ChevronRight className="w-3.5 h-3.5" />
                        </Button>
                    </div>
                </div>
            </div>

            {/* Table */}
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
                                    className="py-8 text-center text-muted-foreground"
                                >
                                    Chargement du catalogue Odoo...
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