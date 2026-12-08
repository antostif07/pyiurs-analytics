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
} from "@tanstack/react-table";
import { ChevronLeft, ChevronRight, RotateCcw, Search } from "lucide-react";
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
import { SortableHeader, formatUsd } from "../../_components/types";
import { PromoResultHsRow, PromoResultSaleLine, PromoResultShopRow } from "../../../_lib/types";

export function HsResultsTable({ rows }: { rows: PromoResultHsRow[] }) {
    const [sorting, setSorting] = useState<SortingState>([
        { id: "qtySold", desc: true },
    ]);
    const [pagination, setPagination] = useState<PaginationState>({
        pageIndex: 0,
        pageSize: 20,
    });

    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState<"all" | "sold" | "unsold">(
        "all"
    );
    const [segmentFilter, setSegmentFilter] = useState("all");

    const segments = useMemo(() => {
        const set = new Set<string>();
        for (const r of rows) {
            r.segment
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean)
                .forEach((s) => set.add(s));
        }
        return Array.from(set).sort();
    }, [rows]);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return rows.filter((r) => {
            if (statusFilter === "sold" && r.qtySold <= 0) return false;
            if (statusFilter === "unsold" && r.qtySold > 0) return false;
            if (segmentFilter !== "all") {
                const segs = r.segment.split(",").map((s) => s.trim());
                if (!segs.includes(segmentFilter)) return false;
            }
            if (q) {
                const hay =
                    `${r.hs_code} ${r.color} ${r.category} ${r.segment} ${r.brand}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [rows, search, statusFilter, segmentFilter]);

    const columns = useMemo<ColumnDef<PromoResultHsRow>[]>(
        () => [
            {
                accessorKey: "hs_code",
                header: ({ column }) => (
                    <SortableHeader column={column} title="Article / HS Code" />
                ),
                cell: ({ row }) => {
                    const r = row.original;
                    return (
                        <div className="flex items-center gap-3">
                            <div className="w-9 h-9 shrink-0 rounded overflow-hidden border border-border/50">
                                <ProductImage src={r.imageUrl} alt={r.hs_code} />
                            </div>
                            <div>
                                <div className="font-mono font-semibold text-foreground">
                                    {r.hs_code}
                                </div>
                                <div className="text-[10px] text-muted-foreground">
                                    {r.category || "—"} • {r.segment || r.brand}
                                </div>
                            </div>
                        </div>
                    );
                },
            },
            {
                accessorKey: "oldPrice",
                header: ({ column }) => (
                    <SortableHeader column={column} title="Ancien Prix" align="right" />
                ),
                cell: ({ row }) => {
                    const oldP = row.original.oldPrice;
                    return (
                        <div className="text-right font-mono text-muted-foreground">
                            {oldP > 0 ? (
                                <span className="line-through">{formatUsd(oldP)}</span>
                            ) : (
                                "—"
                            )}
                        </div>
                    );
                },
            },
            {
                accessorKey: "promoPrice",
                header: ({ column }) => (
                    <SortableHeader column={column} title="Prix Promo" align="right" />
                ),
                cell: ({ row }) => {
                    const { promoPrice, oldPrice } = row.original;
                    const discountPct =
                        oldPrice > 0 && promoPrice > 0 && oldPrice > promoPrice
                            ? Math.round(((oldPrice - promoPrice) / oldPrice) * 100)
                            : 0;
                    return (
                        <div className="text-right font-mono">
                            <span className="font-semibold text-foreground">
                                {promoPrice > 0 ? formatUsd(promoPrice) : "—"}
                            </span>
                            {discountPct > 0 && (
                                <span className="ml-1 text-[9px] font-semibold text-emerald-600 dark:text-emerald-400">
                                    -{discountPct}%
                                </span>
                            )}
                        </div>
                    );
                },
            },
            {
                accessorKey: "qtySold",
                header: ({ column }) => (
                    <SortableHeader column={column} title="Vendus" align="right" />
                ),
                cell: ({ row }) => {
                    const q = row.original.qtySold;
                    return (
                        <div className="text-right">
                            <Badge
                                variant={q > 0 ? "default" : "secondary"}
                                className="font-mono text-[10px]"
                            >
                                {q}
                            </Badge>
                        </div>
                    );
                },
            },
            {
                accessorKey: "remainingStock",
                header: ({ column }) => (
                    <SortableHeader column={column} title="Stock Restant" align="right" />
                ),
                cell: ({ row }) => (
                    <div className="text-right font-mono text-muted-foreground">
                        {row.original.remainingStock}
                    </div>
                ),
            },
            {
                accessorKey: "sellThroughPct",
                header: ({ column }) => (
                    <SortableHeader column={column} title="Écoulement" />
                ),
                cell: ({ row }) => {
                    const pct = Math.min(100, Math.max(0, row.original.sellThroughPct));
                    return (
                        <div className="flex items-center gap-2">
                            <div className="h-1.5 w-16 bg-muted rounded-full overflow-hidden">
                                <div
                                    className={`h-full ${pct >= 50
                                        ? "bg-emerald-500"
                                        : pct > 0
                                            ? "bg-indigo-500"
                                            : "bg-muted-foreground/30"
                                        }`}
                                    style={{ width: `${pct}%` }}
                                />
                            </div>
                            <span className="font-mono text-[10px]">{pct.toFixed(1)}%</span>
                        </div>
                    );
                },
            },
            {
                accessorKey: "revenueTtc",
                header: ({ column }) => (
                    <SortableHeader column={column} title="CA TTC" align="right" />
                ),
                cell: ({ row }) => (
                    <div className="text-right font-mono font-semibold text-foreground">
                        {formatUsd(row.original.revenueTtc)}
                    </div>
                ),
            },
            {
                accessorKey: "marginHt",
                header: ({ column }) => (
                    <SortableHeader column={column} title="Marge HT" align="right" />
                ),
                cell: ({ row }) => {
                    const m = row.original.marginHt;
                    return (
                        <div
                            className={`text-right font-mono font-semibold ${m > 0
                                ? "text-emerald-600 dark:text-emerald-400"
                                : m < 0
                                    ? "text-rose-600"
                                    : "text-muted-foreground"
                                }`}
                        >
                            {formatUsd(m)}
                        </div>
                    );
                },
            },
            {
                accessorKey: "ordersCount",
                header: ({ column }) => (
                    <SortableHeader column={column} title="Tickets" align="right" />
                ),
                cell: ({ row }) => (
                    <div className="text-right font-mono text-muted-foreground">
                        {row.original.ordersCount}
                    </div>
                ),
            },
        ],
        []
    );

    const table = useReactTable({
        data: filtered,
        columns,
        state: { sorting, pagination },
        onSortingChange: setSorting,
        onPaginationChange: setPagination,
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
    });

    const pageCount = Math.max(1, table.getPageCount());
    const hasFilters =
        search !== "" || statusFilter !== "all" || segmentFilter !== "all";

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                    <div className="relative w-60">
                        <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => {
                                setSearch(e.target.value);
                                setPagination((p) => ({ ...p, pageIndex: 0 }));
                            }}
                            placeholder="HS Code, catégorie, marque..."
                            className="h-7 w-full rounded-md border border-border bg-card pl-8 pr-3 text-[11px]"
                        />
                    </div>

                    <select
                        value={statusFilter}
                        onChange={(e) => {
                            setStatusFilter(e.target.value as "all" | "sold" | "unsold");
                            setPagination((p) => ({ ...p, pageIndex: 0 }));
                        }}
                        className="h-7 rounded-md border border-border bg-card px-2 text-[11px]"
                    >
                        <option value="all">Tous ({rows.length})</option>
                        <option value="sold">Vendus (&gt; 0)</option>
                        <option value="unsold">Invendus (0)</option>
                    </select>

                    <select
                        value={segmentFilter}
                        onChange={(e) => {
                            setSegmentFilter(e.target.value);
                            setPagination((p) => ({ ...p, pageIndex: 0 }));
                        }}
                        className="h-7 rounded-md border border-border bg-card px-2 text-[11px]"
                    >
                        <option value="all">Tous segments</option>
                        {segments.map((s) => (
                            <option key={s} value={s}>
                                {s}
                            </option>
                        ))}
                    </select>

                    {hasFilters && (
                        <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                                setSearch("");
                                setStatusFilter("all");
                                setSegmentFilter("all");
                            }}
                            className="h-7 px-2 text-[11px] text-rose-600 gap-1"
                        >
                            <RotateCcw className="w-3 h-3" /> Reset
                        </Button>
                    )}
                </div>

                <div className="flex items-center gap-1.5 text-[11px]">
                    <Button
                        size="sm"
                        variant="outline"
                        disabled={!table.getCanPreviousPage()}
                        onClick={() => table.previousPage()}
                        className="h-7 w-7 p-0"
                    >
                        <ChevronLeft className="w-3.5 h-3.5" />
                    </Button>
                    <span className="font-mono px-1">
                        Page {pagination.pageIndex + 1} / {pageCount} ({filtered.length})
                    </span>
                    <Button
                        size="sm"
                        variant="outline"
                        disabled={!table.getCanNextPage()}
                        onClick={() => table.nextPage()}
                        className="h-7 w-7 p-0"
                    >
                        <ChevronRight className="w-3.5 h-3.5" />
                    </Button>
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
                        {table.getRowModel().rows.length === 0 ? (
                            <TableRow>
                                <TableCell
                                    colSpan={columns.length}
                                    className="py-8 text-center text-muted-foreground"
                                >
                                    Aucune donnée de vente trouvée pour cette sélection.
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

export function ShopsBreakdownTable({ rows }: { rows: PromoResultShopRow[] }) {
    return (
        <div className="rounded-lg border border-border/60 bg-card overflow-hidden shadow-2xs">
            <Table className="text-[11px]">
                <TableHeader className="bg-slate-900 text-white">
                    <TableRow className="hover:bg-slate-900 border-none">
                        <TableHead className="py-2 px-3 text-white">Boutique / POS</TableHead>
                        <TableHead className="py-2 px-3 text-white text-right">Tickets</TableHead>
                        <TableHead className="py-2 px-3 text-white text-right">Unités vendues</TableHead>
                        <TableHead className="py-2 px-3 text-white text-right">CA TTC</TableHead>
                        <TableHead className="py-2 px-3 text-white text-right">Part CA</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {rows.length === 0 ? (
                        <TableRow>
                            <TableCell colSpan={5} className="py-6 text-center text-muted-foreground">
                                Aucune vente enregistrée sur les points de vente.
                            </TableCell>
                        </TableRow>
                    ) : (
                        rows.map((s) => (
                            <TableRow key={s.shopName} className="hover:bg-muted/40">
                                <TableCell className="py-2 px-3 font-semibold">{s.shopName}</TableCell>
                                <TableCell className="py-2 px-3 text-right font-mono">{s.ordersCount}</TableCell>
                                <TableCell className="py-2 px-3 text-right font-mono font-semibold">{s.qtySold}</TableCell>
                                <TableCell className="py-2 px-3 text-right font-mono">{formatUsd(s.revenueTtc)}</TableCell>
                                <TableCell className="py-2 px-3 text-right font-mono text-emerald-600">{s.sharePct}%</TableCell>
                            </TableRow>
                        ))
                    )}
                </TableBody>
            </Table>
        </div>
    );
}

export function RecentSalesTable({ rows }: { rows: PromoResultSaleLine[] }) {
    return (
        <div className="rounded-lg border border-border/60 bg-card overflow-hidden shadow-2xs">
            <Table className="text-[11px]">
                <TableHeader className="bg-slate-900 text-white">
                    <TableRow className="hover:bg-slate-900 border-none">
                        <TableHead className="py-2 px-3 text-white">Date</TableHead>
                        <TableHead className="py-2 px-3 text-white">Ticket / Boutique</TableHead>
                        <TableHead className="py-2 px-3 text-white">Produit / Barcode</TableHead>
                        <TableHead className="py-2 px-3 text-white">HS Code</TableHead>
                        <TableHead className="py-2 px-3 text-white text-right">Qté</TableHead>
                        <TableHead className="py-2 px-3 text-white text-right">Total TTC</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {rows.length === 0 ? (
                        <TableRow>
                            <TableCell colSpan={6} className="py-6 text-center text-muted-foreground">
                                Aucune ligne de vente POS sur la période.
                            </TableCell>
                        </TableRow>
                    ) : (
                        rows.map((line) => (
                            <TableRow key={line.lineId} className="hover:bg-muted/40">
                                <TableCell className="py-2 px-3 font-mono text-[10px] text-muted-foreground whitespace-nowrap">
                                    {line.dateOrder}
                                </TableCell>
                                <TableCell className="py-2 px-3">
                                    <div className="font-semibold">{line.shopName}</div>
                                    <div className="text-[10px] font-mono text-muted-foreground">
                                        {line.orderName}
                                    </div>
                                </TableCell>
                                <TableCell className="py-2 px-3">
                                    <div className="font-medium truncate max-w-[240px]">
                                        {line.productName}
                                    </div>
                                    <div className="text-[10px] font-mono text-muted-foreground">
                                        {line.barcode || "—"}
                                    </div>
                                </TableCell>
                                <TableCell className="py-2 px-3 font-mono font-semibold">
                                    {line.hs_code}
                                </TableCell>
                                <TableCell className="py-2 px-3 text-right font-mono font-semibold">
                                    {line.qty}
                                </TableCell>
                                <TableCell className="py-2 px-3 text-right font-mono font-semibold">
                                    {formatUsd(line.totalTtc)}
                                </TableCell>
                            </TableRow>
                        ))
                    )}
                </TableBody>
            </Table>
        </div>
    );
}