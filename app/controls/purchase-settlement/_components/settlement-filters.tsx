"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalendarIcon, FilterX, Layers, Search } from "lucide-react";
import { endOfMonth, format, parseISO, startOfMonth, subMonths } from "date-fns";
import { fr } from "date-fns/locale";
import type { DateRange } from "react-day-picker";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

interface SettlementFiltersProps {
    from: string;
    to: string;
    status: string;
    source: string;
    search: string;
    availableSources: string[];
    onSearchChange: (val: string) => void;
}

const selectClass =
    "h-7 text-[11.5px] bg-secondary/60 border-border hover:border-ring/60 focus:border-ring text-foreground/80 rounded-lg";

export default function SettlementFilters({
    from,
    to,
    status,
    source,
    search,
    availableSources,
    onSearchChange,
}: SettlementFiltersProps) {
    const pathname = usePathname();
    const router = useRouter();
    const searchParams = useSearchParams();

    const [dateOpen, setDateOpen] = useState(false);
    const [draftRange, setDraftRange] = useState<DateRange | undefined>({
        from: parseISO(from),
        to: parseISO(to),
    });

    const updateUrlParam = (key: string, val: string | null) => {
        const next = new URLSearchParams(searchParams.toString());
        if (!val || val === "all") next.delete(key);
        else next.set(key, val);
        const qs = next.toString();
        window.history.replaceState(null, "", qs ? `${pathname}?${qs}` : pathname);
    };

    const applyRange = (range: DateRange | undefined) => {
        if (!range?.from) return;
        const next = new URLSearchParams(searchParams.toString());
        const fromIso = format(range.from, "yyyy-MM-dd");
        const toIso = format(range.to ?? range.from, "yyyy-MM-dd");
        next.set("from", fromIso);
        next.set("to", toIso);
        const qs = next.toString();
        router.replace(qs ? `${pathname}?${qs}` : pathname);
        setDateOpen(false);
    };

    const now = new Date();
    const committedFrom = parseISO(from);
    const committedTo = parseISO(to);

    return (
        <div className="flex flex-wrap items-center gap-1.5">
            {/* Recherche textuelle */}
            <div className="relative w-56 sm:w-64">
                <Search className="w-3 h-3 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                    type="text"
                    value={search}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder="Rechercher PO, fournisseur, frais..."
                    className="w-full h-7 pl-7 pr-7 rounded-lg border border-border bg-secondary/60 text-[11px] focus:outline-none focus:ring-1 focus:ring-ring text-foreground"
                />
                {search && (
                    <button
                        onClick={() => onSearchChange("")}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                        <FilterX className="w-3 h-3" />
                    </button>
                )}
            </div>

            {/* Date Range Popover */}
            <Popover open={dateOpen} onOpenChange={setDateOpen}>
                <PopoverTrigger asChild>
                    <Button variant="outline" size="sm" className="h-7 px-2 text-[11px] gap-1.5 font-normal">
                        <CalendarIcon className="w-3 h-3 text-muted-foreground shrink-0" />
                        {format(committedFrom, "dd MMM", { locale: fr })}
                        <span className="text-muted-foreground/50">→</span>
                        {format(committedTo, "dd MMM yy", { locale: fr })}
                    </Button>
                </PopoverTrigger>
                <PopoverContent align="start" className="w-auto p-0 rounded-xl shadow-2xl">
                    <div className="flex flex-wrap gap-1 border-b border-border/60 p-2">
                        <Button
                            variant="ghost"
                            size="sm"
                            className="h-6 px-2 text-[10px]"
                            onClick={() => applyRange({ from: startOfMonth(now), to: now })}
                        >
                            Ce mois
                        </Button>
                        <Button
                            variant="ghost"
                            size="sm"
                            className="h-6 px-2 text-[10px]"
                            onClick={() => {
                                const prev = subMonths(now, 1);
                                applyRange({ from: startOfMonth(prev), to: endOfMonth(prev) });
                            }}
                        >
                            Mois dernier
                        </Button>
                        <Button
                            variant="ghost"
                            size="sm"
                            className="h-6 px-2 text-[10px]"
                            onClick={() =>
                                applyRange({ from: startOfMonth(subMonths(now, 2)), to: now })
                            }
                        >
                            3 derniers mois
                        </Button>
                    </div>
                    <Calendar
                        mode="range"
                        numberOfMonths={2}
                        locale={fr}
                        defaultMonth={draftRange?.from ?? committedFrom}
                        selected={draftRange}
                        onSelect={setDraftRange}
                        className="p-3"
                    />
                    <div className="flex items-center justify-end gap-2 border-t border-border/60 p-2">
                        <Button variant="ghost" size="sm" className="h-7 text-[11px]" onClick={() => setDateOpen(false)}>
                            Annuler
                        </Button>
                        <Button
                            size="sm"
                            className="h-7 text-[11px]"
                            disabled={!draftRange?.from}
                            onClick={() => applyRange(draftRange)}
                        >
                            Appliquer
                        </Button>
                    </div>
                </PopoverContent>
            </Popover>

            {/* Source */}
            {availableSources.length > 1 && (
                <Select
                    value={source}
                    onValueChange={(v) => updateUrlParam("source", v)}
                >
                    <SelectTrigger className={cn(selectClass, "w-[160px]")}>
                        <Layers className="w-3 h-3 text-muted-foreground shrink-0" />
                        <SelectValue placeholder="Toutes sources" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all" className="text-xs">Toutes sources</SelectItem>
                        {availableSources.map((s) => (
                            <SelectItem key={s} value={s} className="text-xs">{s}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            )}

            {/* Onglets Statut */}
            <div className="flex items-center gap-1 rounded-lg border border-border bg-card p-0.5">
                {(
                    [
                        { id: "all", label: "Toutes" },
                        { id: "pending", label: "En cours" },
                        { id: "cleared", label: "Apurées (0 $)" },
                    ] as const
                ).map((tab) => (
                    <button
                        key={tab.id}
                        type="button"
                        onClick={() => updateUrlParam("status", tab.id)}
                        className={cn(
                            "px-2.5 py-0.5 rounded-md text-[10.5px] font-medium transition-colors",
                            status === tab.id
                                ? "bg-primary text-primary-foreground"
                                : "text-muted-foreground hover:text-foreground",
                        )}
                    >
                        {tab.label}
                    </button>
                ))}
            </div>
        </div>
    );
}