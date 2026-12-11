"use client";

import * as React from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
} from "@/components/ui/command";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover";

export interface ComboboxOption {
    value: string;
    label: string;
    /** Contenu custom affiché dans le trigger et dans la liste (optionnel). */
    render?: React.ReactNode;
    /** Texte additionnel utilisé pour la recherche (optionnel). */
    keywords?: string;
}

interface ComboboxProps {
    options: ComboboxOption[];
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    searchPlaceholder?: string;
    emptyMessage?: string;
    disabled?: boolean;
    className?: string;
    triggerClassName?: string;
}

export function Combobox({
    options,
    value,
    onChange,
    placeholder = "Sélectionner…",
    searchPlaceholder = "Rechercher…",
    emptyMessage = "Aucun résultat.",
    disabled = false,
    triggerClassName,
}: ComboboxProps) {
    const [open, setOpen] = React.useState(false);
    const selected = options.find((o) => o.value === value);

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button
                    variant="outline"
                    role="combobox"
                    aria-expanded={open}
                    disabled={disabled}
                    className={cn(
                        "h-8 w-full justify-between text-xs font-normal px-2",
                        !selected && "text-muted-foreground",
                        triggerClassName,
                    )}
                >
                    <span className="truncate">
                        {selected ? (selected.render ?? selected.label) : placeholder}
                    </span>
                    <ChevronsUpDown className="ml-2 h-3 w-3 shrink-0 opacity-50" />
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
                <Command
                    filter={(itemValue, search) => {
                        const opt = options.find((o) => o.value === itemValue);
                        const haystack = `${opt?.label ?? ""} ${opt?.keywords ?? ""}`.toLowerCase();
                        return haystack.includes(search.toLowerCase()) ? 1 : 0;
                    }}
                >
                    <CommandInput placeholder={searchPlaceholder} className="h-8 text-xs" />
                    <CommandList className="max-h-72">
                        <CommandEmpty className="py-4 text-xs text-center text-muted-foreground">
                            {emptyMessage}
                        </CommandEmpty>
                        <CommandGroup>
                            {options.map((opt) => (
                                <CommandItem
                                    key={opt.value}
                                    value={opt.value}
                                    onSelect={(v) => {
                                        onChange(v === value ? "" : v);
                                        setOpen(false);
                                    }}
                                    className="text-xs"
                                >
                                    <Check
                                        className={cn(
                                            "mr-2 h-3 w-3",
                                            value === opt.value ? "opacity-100" : "opacity-0",
                                        )}
                                    />
                                    {opt.render ?? opt.label}
                                </CommandItem>
                            ))}
                        </CommandGroup>
                    </CommandList>
                </Command>
            </PopoverContent>
        </Popover>
    );
}