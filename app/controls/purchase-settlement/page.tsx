import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getServerAuth } from "@/lib/supabase/server";
import { fetchSettlementBatches } from "./_lib/server/settlement-service";
import PurchaseSettlementClient from "./purchase-settlement-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
    title: "Rapprochement Achats & Apurement à Zéro | Contrôles",
    description: "Contrôle des décaissements achats, rattachement des PO Odoo et apurement à zéro.",
};

interface PageProps {
    searchParams: Promise<{
        year?: string;
        from?: string;
        to?: string;
        status?: string;
        source?: string;
    }>;
}

export default async function PurchaseSettlementPage({ searchParams }: PageProps) {
    const [params, auth] = await Promise.all([searchParams, getServerAuth()]);

    if (!auth.user) {
        redirect("/login?next=/controls/purchase-settlement");
    }
    if (!auth.profile || !["admin", "controller"].includes(auth.profile?.role ?? "")) {
        redirect("/unauthorized?reason=insufficient_permissions");
    }

    const year = Number(params?.year) || new Date().getFullYear();
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const defFrom = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`;
    const defTo = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

    const from = params?.from || defFrom;
    const to = params?.to || defTo;

    const batches = await fetchSettlementBatches(year);

    return (
        <Suspense
            fallback={
                <div className="p-5 space-y-4 animate-pulse">
                    <div className="h-16 rounded-lg bg-muted/40" />
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                        {[0, 1, 2, 3].map((i) => (
                            <div key={i} className="h-24 rounded-lg bg-muted/40" />
                        ))}
                    </div>
                    <div className="h-80 rounded-lg bg-muted/40" />
                </div>
            }
        >
            <PurchaseSettlementClient
                initialBatches={batches}
                currentYear={year}
                initialFrom={from}
                initialTo={to}
                initialStatus={params?.status || "all"}
                initialSource={params?.source || "all"}
            />
        </Suspense>
    );
}