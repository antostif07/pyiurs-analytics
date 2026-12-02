"use server";

import { revalidatePath } from "next/cache";
import { createClient, getServerAuth } from "@/lib/supabase/server";
import type { ProductLine } from "../import-types";
import type { Json } from "@/lib/supabase/database.types";

function toJson<T>(value: T): Json {
    return value as unknown as Json;
}

function rowToSession(row: Record<string, unknown>): PurchaseImportSession {
    return {
        id: row.id as string,
        last_modified_by: (row.last_modified_by as string | null) ?? null,
        selected_po_id: row.selected_po_id as number,
        selected_po_data: row.selected_po_data as PurchaseImportSession["selected_po_data"],
        polog: (row.polog as string) ?? "",
        date_chargement: (row.date_chargement as string) ?? "",
        departement: (row.departement as string) ?? "Beauty",
        products: (row.products as ProductLine[]) ?? [],
        status: row.status as "draft" | "exported" | "archived",
        created_at: row.created_at as string,
        updated_at: row.updated_at as string,
    };
}

export interface PurchaseImportSession {
    id: string;
    last_modified_by: string | null;
    selected_po_id: number;
    selected_po_data: {
        id: number;
        name: string;
        externalId: string;
        supplierRef: string;
        supplierId: number;
        supplierName: string;
    };
    polog: string;
    date_chargement: string;
    departement: string;
    products: ProductLine[];
    status: "draft" | "exported" | "archived";
    created_at: string;
    updated_at: string;
}

interface SavePayload {
    sessionId: string;
    selected_po_id: number;
    selected_po_data: PurchaseImportSession["selected_po_data"];
    polog: string;
    date_chargement: string;
    departement: string;
    products: ProductLine[];
    knownUpdatedAt?: string;
}

export async function findOrCreateSession(
    selectedPoId: number,
    selectedPoData: PurchaseImportSession["selected_po_data"],
): Promise<{ session: PurchaseImportSession | null; error?: string }> {
    const auth = await getServerAuth();
    if (!auth.user) return { session: null, error: "Non authentifié" };

    const supabase = await createClient();

    const { data: existing } = await supabase
        .from("purchase_import_sessions")
        .select("*")
        .eq("selected_po_id", selectedPoId)
        .eq("status", "draft")
        .maybeSingle();

    if (existing) return { session: rowToSession(existing) };

    const { data: created, error } = await supabase
        .from("purchase_import_sessions")
        .insert({
            last_modified_by: auth.user.id,
            selected_po_id: selectedPoId,
            selected_po_data: selectedPoData,
            products: [],
            status: "draft",
        })
        .select("*")
        .single();

    if (error) {
        const { data: retry } = await supabase
            .from("purchase_import_sessions")
            .select("*")
            .eq("selected_po_id", selectedPoId)
            .eq("status", "draft")
            .maybeSingle();

        if (retry) return { session: rowToSession(retry) };
        return { session: null, error: error.message };
    }

    return { session: rowToSession(created) };
}

export async function saveSession(payload: SavePayload): Promise<{
    session: PurchaseImportSession | null;
    conflict?: boolean;
    error?: string;
}> {
    const auth = await getServerAuth();
    if (!auth.user) return { session: null, error: "Non authentifié" };

    const supabase = await createClient();

    if (payload.knownUpdatedAt) {
        const { data: fresh } = await (supabase as any)
            .from("purchase_import_sessions")
            .select("updated_at")
            .eq("id", payload.sessionId)
            .maybeSingle();

        if (fresh && fresh.updated_at !== payload.knownUpdatedAt) {
            return {
                session: null,
                conflict: true,
                error: "Session modifiée par un autre utilisateur",
            };
        }
    }

    const { data, error } = await (supabase as any)
        .from("purchase_import_sessions")
        .update({
            last_modified_by: auth.user.id,
            selected_po_data: toJson(payload.selected_po_data),
            polog: payload.polog,
            date_chargement: payload.date_chargement,
            departement: payload.departement,
            products: toJson(payload.products),
            updated_at: new Date().toISOString(),
        })
        .eq("id", payload.sessionId)
        .eq("status", "draft")
        .select("*")
        .single();

    if (error) return { session: null, error: error.message };
    return { session: rowToSession(data) };
}

export async function loadSessionById(
    sessionId: string,
): Promise<{ session: PurchaseImportSession | null; error?: string }> {
    const auth = await getServerAuth();
    if (!auth.user) return { session: null, error: "Non authentifié" };

    const supabase = await createClient();
    const { data, error } = await supabase
        .from("purchase_import_sessions")
        .select("*")
        .eq("id", sessionId)
        .maybeSingle();

    if (error) return { session: null, error: error.message };
    return { session: data ? rowToSession(data) : null };
}

export async function markSessionExported(
    sessionId: string,
): Promise<{ success: boolean; error?: string }> {
    const auth = await getServerAuth();
    if (!auth.user) return { success: false, error: "Non authentifié" };

    const supabase = await createClient();
    const { error } = await supabase
        .from("purchase_import_sessions")
        .update({
            status: "exported",
            exported_at: new Date().toISOString(),
        })
        .eq("id", sessionId);

    if (error) return { success: false, error: error.message };
    revalidatePath("/inventory/purchases/import-generator");
    return { success: true };
}

export async function resetSession(
    sessionId: string,
    selectedPoData: PurchaseImportSession["selected_po_data"],
): Promise<{ session: PurchaseImportSession | null; error?: string }> {
    const auth = await getServerAuth();
    if (!auth.user) return { session: null, error: "Non authentifié" };

    const supabase = await createClient();
    const { data, error } = await supabase
        .from("purchase_import_sessions")
        .update({
            last_modified_by: auth.user.id,
            selected_po_data: selectedPoData,
            polog: "",
            date_chargement: "",
            departement: "Beauty",
            products: [],
        })
        .eq("id", sessionId)
        .eq("status", "draft")
        .select("*")
        .single();

    if (error) return { session: null, error: error.message };
    return { session: rowToSession(data) };
}