import { NextRequest, NextResponse } from "next/server";
import * as ftp from "basic-ftp";
import { Readable } from "stream";
import path from "node:path";
import { createClient, getServerAuth } from "@/lib/supabase/server";
import { canAccessStockPo } from "@/lib/auth/roles";
import { clearStockPoReportCache } from "@/app/controls/stock-po/_lib/server/stock-po-service";

export const dynamic = "force-dynamic";

const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
const MAX_SIZE = 15 * 1024 * 1024;

export async function POST(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> },
) {
    const auth = await getServerAuth();
    if (!auth.user || !auth.profile || !canAccessStockPo(auth.profile.role)) {
        return NextResponse.json({ error: "Non autorisé" }, { status: 403 });
    }

    const odooPoId = Number((await params).id);
    if (!Number.isFinite(odooPoId) || odooPoId <= 0) {
        return NextResponse.json({ error: "ID PO invalide" }, { status: 400 });
    }

    const formData = await req.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
        return NextResponse.json({ error: "Fichier scan manquant" }, { status: 400 });
    }
    if (file.size > MAX_SIZE) {
        return NextResponse.json({ error: "Fichier trop lourd (max 15 Mo)" }, { status: 400 });
    }
    if (!ALLOWED_MIME.includes(file.type)) {
        return NextResponse.json({ error: "Format non autorisé (PDF ou Image)" }, { status: 400 });
    }

    const client = new ftp.Client();
    client.ftp.verbose = false;

    try {
        await client.access({
            host: process.env.FTP_HOST,
            user: process.env.FTP_USER,
            password: process.env.FTP_PASSWORD,
            secure: false,
        });

        const remoteDir = process.env.FTP_REMOTE_DIR || "/";
        await client.cd(remoteDir);

        const ext = file.name.split(".").pop()?.toLowerCase() ?? "bin";
        const ftpFileName = `BT-PO${odooPoId}-${Date.now()}.${ext}`;

        const buffer = Buffer.from(await file.arrayBuffer());
        await client.uploadFrom(Readable.from(buffer), ftpFileName);

        const publicUrl = `https://${process.env.NEXT_PUBLIC_IMAGES_DIR || "images.bybkm.fr"}/${ftpFileName}`;
        const nowIso = new Date().toISOString();

        const supabase = await createClient();
        const { error: upsertErr } = await (supabase as any)
            .from("stock_po_validations")
            .upsert(
                {
                    odoo_po_id: odooPoId,
                    transfer_slip_url: publicUrl,
                    transfer_slip_name: file.name,
                    transfer_slip_uploaded_by: auth.user.id,
                    transfer_slip_uploaded_at: nowIso,
                    updated_at: nowIso,
                },
                { onConflict: "odoo_po_id" },
            );

        if (upsertErr) throw upsertErr;

        clearStockPoReportCache();

        return NextResponse.json({
            success: true,
            url: publicUrl,
            fileName: file.name,
        });
    } catch (err: any) {
        console.error("[FTP_TRANSFER_SLIP_ERROR]", err);
        return NextResponse.json({ error: err.message || "Erreur upload FTP" }, { status: 500 });
    } finally {
        client.close();
    }
}