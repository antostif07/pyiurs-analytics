import { ArrowUpDown } from "lucide-react";
import type { Column } from "@tanstack/react-table";
import type {
    CatalogFilterOptions,
    CatalogPageResult,
} from "../../_lib/promo-odoo";
import type { PromoStatus } from "../../actions";

export interface SelectedPromoItemView {
    id: string;
    promo_id: string;
    hs_code: string;
    promo_price: number;
    imageUrl: string;
    color: string;
    cost: number;
    currentPrice: number;
    totalStock: number;
    variantCount: number;
    createDate: string | null;
}

export interface PromoDetailInitial {
    promo: {
        id: string;
        promo_name: string;
        status: PromoStatus;
        start_date: string | null;
        end_date: string | null;
    };
    selectedItems: SelectedPromoItemView[];
    initialCatalog: CatalogPageResult;
    filterOptions: CatalogFilterOptions;
}

export function formatUsd(value: number) {
    return new Intl.NumberFormat("fr-FR", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 2,
    }).format(value || 0);
}

export function formatDateShort(dateStr: string | null) {
    if (!dateStr) return "Illimitée";
    return new Intl.DateTimeFormat("fr-FR", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    }).format(new Date(dateStr));
}

export function parseOdooDateMs(dateStr: string | null): number {
    if (!dateStr) return 0;
    const iso = dateStr.includes("T") ? dateStr : `${dateStr.replace(" ", "T")}Z`;
    const t = Date.parse(iso);
    return Number.isNaN(t) ? 0 : t;
}

export function formatOdooDate(dateStr: string | null) {
    const ms = parseOdooDateMs(dateStr);
    if (!ms) return "—";
    return new Intl.DateTimeFormat("fr-FR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
    }).format(new Date(ms));
}

export function SortableHeader<TData>({
    column,
    title,
    align = "left",
}: {
    column: Column<TData, unknown>;
    title: string;
    align?: "left" | "right";
}) {
    return (
        <button
      type= "button"
    onClick = {() => column.toggleSorting(column.getIsSorted() === "asc")
}
className = {`inline-flex items-center gap-1 text-[10px] font-bold text-white uppercase tracking-wider hover:text-white/80 transition-colors ${align === "right" ? "w-full justify-end" : ""
    }`}
    >
    { title }
    < ArrowUpDown className = "h-3 w-3 opacity-60 shrink-0" />
        </button>
  );
}