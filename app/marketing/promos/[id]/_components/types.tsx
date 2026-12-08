import { ArrowUpDown } from "lucide-react";
import type { Column } from "@tanstack/react-table";
import type { PromoStatus } from "../../actions";

export interface SavedPromoItem {
    id: string;
    promo_id: string;
    hs_code: string;
    promo_price: number;
    ceo_validated_price: number | null;
}

export interface SelectedPromoItemView extends SavedPromoItem {
    imageUrl: string;
    color: string;
    category: string;
    segment: string;
    brand: string;
    cost: number;
    oldPrice: number;
    currentPrice: number;
    displayPrice: number;
    totalStock: number;
    variantCount: number;
    createDate: string | null;
}

export interface PromoMeta {
    id: string;
    promo_name: string;
    status: PromoStatus;
    start_date: string | null;
    end_date: string | null;
}

export function buildPromoImageUrl(
    hsCode: string,
    color: string,
    segment = ""
): string {
    const base =
        process.env.NEXT_PUBLIC_IMAGES_DIR ??
        (typeof process !== "undefined" ? process.env.FTP_REMOTE_DIR : undefined) ??
        "images.bybkm.fr";
    const cleanBase = base.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
    const sanitize = (v: string) => v.trim().replace(/[\s/,]/g, "_");
    const cleanHs = sanitize(hsCode);

    if (segment.trim().toLowerCase().includes("beauty")) {
        return `http://${cleanBase}/${cleanHs}_.jpg`;
    }

    const cleanColor = sanitize(color);
    const fileName = cleanColor ? `${cleanHs}_${cleanColor}.jpg` : `${cleanHs}_.jpg`;
    return `http://${cleanBase}/${fileName}`;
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

export function toDateInputValue(dateStr: string | null): string {
    const ms = parseOdooDateMs(dateStr);
    if (!ms) return "";
    return new Date(ms).toISOString().slice(0, 10);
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
            type="button"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
            className={`inline-flex items-center gap-1 text-[10px] font-bold text-white uppercase tracking-wider hover:text-white/80 transition-colors ${align === "right" ? "w-full justify-end" : ""
                }`}
        >
            {title}
            <ArrowUpDown className="h-3 w-3 opacity-60 shrink-0" />
        </button>
    );
}