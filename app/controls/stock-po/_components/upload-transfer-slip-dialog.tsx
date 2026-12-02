"use client";

import { useState, useRef } from "react";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Loader2, Upload, FileText, ArrowLeftRight, X } from "lucide-react";
import { toast } from "sonner";
import type { StockPoRow } from "../_lib/types";

interface Props {
    order: StockPoRow | null;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onUploaded: (url: string, fileName: string) => void;
}

export default function UploadTransferSlipDialog({
    order,
    open,
    onOpenChange,
    onUploaded,
}: Props) {
    const [file, setFile] = useState<File | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);

    const handleUpload = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!order || !file) return;

        setSubmitting(true);
        const formData = new FormData();
        formData.append("file", file);

        try {
            const res = await fetch(`/api/controls/stock-po/${order.id}/transfer-slip`, {
                method: "POST",
                body: formData,
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);

            onUploaded(data.url, data.fileName);
            setFile(null);
            onOpenChange(false);
        } catch (err: any) {
            toast.error(err.message || "Erreur upload");
        } finally {
            setSubmitting(false);
        }
    };

    if (!order) return null;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-md rounded-2xl p-5">
                <DialogHeader className="border-b border-border/60 pb-3">
                    <DialogTitle className="text-sm font-bold flex items-center gap-2">
                        <ArrowLeftRight className="w-4 h-4 text-violet-600" />
                        Scan Bon de Transfert Stock (FTP)
                    </DialogTitle>
                    <DialogDescription className="text-xs">
                        {order.name} · {order.partnerName}
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleUpload} className="space-y-4 pt-2">
                    <div
                        onClick={() => inputRef.current?.click()}
                        className="border-2 border-dashed border-border rounded-xl p-6 text-center cursor-pointer hover:bg-muted/40 transition-colors"
                    >
                        <input
                            ref={inputRef}
                            type="file"
                            accept=".pdf,image/*"
                            className="hidden"
                            onChange={(e) => {
                                if (e.target.files?.[0]) setFile(e.target.files[0]);
                            }}
                        />
                        {file ? (
                            <div className="flex items-center justify-center gap-2 text-xs font-semibold text-foreground">
                                <FileText className="w-4 h-4 text-violet-600" />
                                <span className="truncate max-w-[240px]">{file.name}</span>
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setFile(null);
                                    }}
                                    className="text-rose-500 hover:text-rose-700"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        ) : (
                            <div className="space-y-1">
                                <Upload className="w-6 h-6 text-muted-foreground mx-auto mb-1" />
                                <p className="text-xs font-semibold text-foreground">
                                    Cliquez pour sélectionner le bon contre-signé
                                </p>
                                <p className="text-[10px] text-muted-foreground">
                                    Format PDF ou Image · Stocké sur votre serveur FTP
                                </p>
                            </div>
                        )}
                    </div>

                    <DialogFooter className="gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={submitting}
                            onClick={() => onOpenChange(false)}
                            className="h-7 text-xs"
                        >
                            Annuler
                        </Button>
                        <Button
                            type="submit"
                            size="sm"
                            disabled={!file || submitting}
                            className="h-7 text-xs bg-violet-600 hover:bg-violet-700 text-white font-medium gap-1.5"
                        >
                            {submitting ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                            Envoyer sur FTP
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}