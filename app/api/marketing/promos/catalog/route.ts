import { NextRequest, NextResponse } from "next/server";
import { getServerAuth } from "@/lib/supabase/server";
import { getCatalogPageByHsCode } from "@/app/marketing/promos/_lib/promo-odoo";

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
        const page = Number(searchParams.get("page") ?? "1");
        const pageSize = Number(searchParams.get("pageSize") ?? "15");
        const search = searchParams.get("search") ?? "";
        const shopId = searchParams.get("shopId") ?? "all";
        const categoryId = searchParams.get("categoryId") ?? "all";
        const segment = searchParams.get("segment") ?? "all";
        const brandId = searchParams.get("brandId") ?? "all";
        const forceRefresh = searchParams.get("refresh") === "1";

        const data = await getCatalogPageByHsCode({
            page,
            pageSize,
            search,
            shopId,
            categoryId,
            segment,
            brandId,
            forceRefresh,
        });

        return NextResponse.json(data);
    } catch (err) {
        console.error("Erreur API catalog promo:", err);
        return NextResponse.json(
            { error: err instanceof Error ? err.message : "Erreur serveur" },
            { status: 500 }
        );
    }
}