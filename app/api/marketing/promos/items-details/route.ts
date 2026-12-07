import { NextRequest, NextResponse } from "next/server";
import { getServerAuth } from "@/lib/supabase/server";
import { getOdooDetailsByHsCodes } from "@/app/marketing/promos/_lib/promo-odoo";

export async function POST(request: NextRequest) {
    const auth = await getServerAuth();
    if (
        !auth.user ||
        !auth.profile ||
        (auth.profile.role !== "admin" && auth.profile.role !== "manager")
    ) {
        return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }

    try {
        const body = (await request.json()) as { hsCodes?: string[] };
        const hsCodes = Array.isArray(body.hsCodes) ? body.hsCodes : [];
        const map = await getOdooDetailsByHsCodes(hsCodes);

        const serialized: Record<string, unknown[]> = {};
        map.forEach((rows, code) => {
            serialized[code] = rows;
        });

        return NextResponse.json({ details: serialized });
    } catch (err) {
        console.error("Erreur API items-details:", err);
        return NextResponse.json(
            { error: err instanceof Error ? err.message : "Erreur serveur" },
            { status: 500 }
        );
    }
}