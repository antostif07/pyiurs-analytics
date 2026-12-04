import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(req: Request) {
    const supabase = await createClient();
    const body = await req.json();
    const { data, error } = await (supabase as any)
        .from("active_promos")
        .insert({
            promo_name: body.promo_name,
            discount_percent: body.discount_percent,
            hs_codes: body.hs_codes,
            start_date: body.start_date,
            end_date: body.end_date || null
        });

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ success: true });
}