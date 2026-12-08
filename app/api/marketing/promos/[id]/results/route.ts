import { NextRequest, NextResponse } from "next/server";
import { getServerAuth } from "@/lib/supabase/server";
import { getPromoCampaignResults } from "@/app/marketing/promos/_lib/promo-results";

export async function GET(
    request: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    const auth = await getServerAuth();
    if (
        !auth.user ||
        !auth.profile ||
        (auth.profile.role !== "admin" && auth.profile.role !== "manager")
    ) {
        return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }

    try {
        const { id } = await context.params;
        const { searchParams } = new URL(request.url);
        const forceRefresh = searchParams.get("refresh") === "1";

        const results = await getPromoCampaignResults(id, forceRefresh);
        return NextResponse.json(results);
    } catch (err) {
        console.error("Erreur API résultats promo:", err);
        return NextResponse.json(
            { error: err instanceof Error ? err.message : "Erreur serveur" },
            { status: 500 }
        );
    }
}