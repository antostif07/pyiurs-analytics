import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getServerAuth } from "@/lib/supabase/server";
import { fetchTrackedAccounts } from "./_lib/server/account-service";
import { fetchPurchaseIntentions } from "./_lib/server/purchase-intentions-service";
import { fetchSettlementPurchaseOrders } from "./_lib/server/purchase-orders-service";
import PurchaseSettlementClient from "./purchase-settlement-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
    title: "Rapprochement Achats & Apurement à Zéro | Contrôles",
    description: "Comptes de trésorerie, intentions de commandes et POs Odoo.",
};

export default async function PurchaseSettlementPage() {
    const auth = await getServerAuth();
    if (!auth.user) redirect("/login?next=/controls/purchase-settlement");
    if (!auth.profile || !["admin", "controller", "financier"].includes(auth.profile?.role ?? "")) {
        redirect("/unauthorized?reason=insufficient_permissions");
    }

    const [accounts, intentions, purchaseOrders] = await Promise.all([
        fetchTrackedAccounts(),
        fetchPurchaseIntentions(),
        fetchSettlementPurchaseOrders(),
    ]);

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
                initialAccounts={accounts}
                initialIntentions={intentions}
                purchaseOrders={purchaseOrders}
            />
        </Suspense>
    );
}