import { NextRequest, NextResponse } from "next/server";
import { getServerAuth } from "@/lib/supabase/server";
import { getFullStockedCatalog } from "@/app/marketing/promos/_lib/promo-odoo";

export async function GET(request: NextRequest) {
    const auth = await getServerAuth();
    if (
        !auth.user ||
        !auth.profile ||
        (auth.profile.role !== "admin" && auth.profile.role !== "manager")
    ) {
        return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }

    try {
        const { searchParams } = new URL(request.url);
        const forceRefresh = searchParams.get("refresh") === "1";
        const data = await getFullStockedCatalog(forceRefresh);
        return NextResponse.json(data);
    } catch (err) {
        console.error("Erreur API catalog promo:", err);
        return NextResponse.json(
            { error: err instanceof Error ? err.message : "Erreur serveur" },
            { status: 500 }
        );
    }
}