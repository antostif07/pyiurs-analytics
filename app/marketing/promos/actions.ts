"use server";

import { revalidatePath } from "next/cache";
import { createClient, getServerAuth } from "@/lib/supabase/server";

export type PromoStatus = "active" | "paused" | "expired";

export type PromoItemInput = {
    hs_code: string;
    promo_price: number;
};

export type ActionResult<T = void> =
    | { ok: true; data?: T }
    | { ok: false; error: string };

async function assertMarketingAccess() {
    const auth = await getServerAuth();
    if (!auth.user || !auth.profile) {
        throw new Error("Session expirée ou profil introuvable.");
    }
    const { role } = auth.profile;
    if (role !== "admin" && role !== "manager") {
        throw new Error("Permissions insuffisantes.");
    }
    return auth;
}

async function syncPromoHsCodes(promoId: string) {
    const supabase = await createClient();
    const { data: items, error } = await supabase
        .from("active_promo_items")
        .select("hs_code")
        .eq("promo_id", promoId);

    if (error) {
        throw new Error(error.message);
    }

    const hsCodes = Array.from(
        new Set((items ?? []).map((i) => i.hs_code.trim()).filter(Boolean))
    );

    const { error: updateErr } = await supabase
        .from("active_promos")
        .update({ hs_codes: hsCodes })
        .eq("id", promoId);

    if (updateErr) {
        throw new Error(updateErr.message);
    }
}

/**
 * Création initiale depuis /marketing/promos/new
 */
export async function createPromoCampaignAction(input: {
    promo_name: string;
    start_date: string;
    end_date?: string | null;
    discount_percent?: number;
    initial_stock?: number;
}): Promise<ActionResult<{ id: string }>> {
    try {
        await assertMarketingAccess();
        const supabase = await createClient();

        const promoName = input.promo_name.trim();
        if (!promoName) {
            return { ok: false, error: "Le nom de la promotion est obligatoire." };
        }

        const startDate =
            input.start_date?.trim() || new Date().toISOString().slice(0, 10);
        const endDate = input.end_date?.trim() ? input.end_date.trim() : null;

        if (endDate && endDate < startDate) {
            return {
                ok: false,
                error: "La date de fin doit être postérieure à la date de début.",
            };
        }

        // Respecte la contrainte SQL : NOT NULL CHECK (discount_percent >= 1 AND discount_percent <= 100)
        const rawDiscount = Math.round(Number(input.discount_percent ?? 1));
        const discountPercent = Math.min(
            100,
            Math.max(1, Number.isFinite(rawDiscount) ? rawDiscount : 1)
        );

        const initialStock = Math.max(0, Math.round(Number(input.initial_stock ?? 0) || 0));

        const { data, error } = await supabase
            .from("active_promos")
            .insert({
                promo_name: promoName,
                start_date: startDate,
                end_date: endDate,
                discount_percent: discountPercent,
                initial_stock: initialStock,
                status: "active",
                hs_codes: [],
                product_ids: [],
            })
            .select("id")
            .single();

        if (error || !data) {
            return {
                ok: false,
                error: error?.message ?? "Erreur lors de la création de la promotion.",
            };
        }

        revalidatePath("/marketing/promos");
        revalidatePath("/marketing");
        return { ok: true, data: { id: data.id } };
    } catch (err) {
        return {
            ok: false,
            error: err instanceof Error ? err.message : "Erreur serveur inattendue.",
        };
    }
}

/**
 * Mise à jour des informations générales d'une promo (nom, dates, statut)
 */
export async function updatePromoMetaAction(input: {
    id: string;
    promo_name: string;
    start_date: string;
    end_date?: string | null;
    status?: PromoStatus;
}): Promise<ActionResult> {
    try {
        await assertMarketingAccess();
        const supabase = await createClient();

        const promoName = input.promo_name.trim();
        if (!promoName) {
            return { ok: false, error: "Le nom de la promotion est obligatoire." };
        }

        const startDate =
            input.start_date?.trim() || new Date().toISOString().slice(0, 10);
        const endDate = input.end_date?.trim() ? input.end_date.trim() : null;

        if (endDate && endDate < startDate) {
            return {
                ok: false,
                error: "La date de fin doit être postérieure à la date de début.",
            };
        }

        const payload: Record<string, unknown> = {
            promo_name: promoName,
            start_date: startDate,
            end_date: endDate,
        };

        if (input.status) {
            payload.status = input.status;
        }

        const { error } = await supabase
            .from("active_promos")
            .update(payload)
            .eq("id", input.id);

        if (error) return { ok: false, error: error.message };

        revalidatePath(`/marketing/promos/${input.id}`);
        revalidatePath("/marketing/promos");
        revalidatePath("/marketing");
        return { ok: true };
    } catch (err) {
        return {
            ok: false,
            error: err instanceof Error ? err.message : "Erreur serveur.",
        };
    }
}

/**
 * Ajoute un hs_code dans active_promo_items (Tableau 1 -> Tableau 2)
 */
export async function addPromoItemAction(input: {
    promo_id: string;
    hs_code: string;
    promo_price?: number;
    product_ids?: number[];
}): Promise<ActionResult<{ id: string; hs_code: string; promo_price: number }>> {
    try {
        await assertMarketingAccess();
        const supabase = await createClient();

        const hsCode = input.hs_code.trim();
        if (!hsCode) {
            return { ok: false, error: "HS Code invalide." };
        }

        const { data: existing, error: checkErr } = await supabase
            .from("active_promo_items")
            .select("id")
            .eq("promo_id", input.promo_id)
            .eq("hs_code", hsCode)
            .maybeSingle();

        if (checkErr) {
            return { ok: false, error: checkErr.message };
        }

        if (existing) {
            return {
                ok: false,
                error: `Le code HS ${hsCode} est déjà dans cette promotion.`,
            };
        }

        const promoPrice = Math.max(0, Number(input.promo_price ?? 0) || 0);

        const { data: inserted, error: insertErr } = await supabase
            .from("active_promo_items")
            .insert({
                promo_id: input.promo_id,
                hs_code: hsCode,
                promo_price: promoPrice,
            })
            .select("id, hs_code, promo_price")
            .single();

        if (insertErr || !inserted) {
            return {
                ok: false,
                error: insertErr?.message ?? "Impossible d'ajouter le code HS.",
            };
        }

        if (input.product_ids && input.product_ids.length > 0) {
            const { data: promo } = await supabase
                .from("active_promos")
                .select("product_ids")
                .eq("id", input.promo_id)
                .single();

            const mergedIds = Array.from(
                new Set([
                    ...(promo?.product_ids ?? []),
                    ...input.product_ids.filter((id) => Number.isInteger(id) && id > 0),
                ])
            );

            await supabase
                .from("active_promos")
                .update({ product_ids: mergedIds })
                .eq("id", input.promo_id);
        }

        await syncPromoHsCodes(input.promo_id);

        revalidatePath(`/marketing/promos/${input.promo_id}`);
        revalidatePath("/marketing/promos");
        revalidatePath("/marketing");

        return {
            ok: true,
            data: {
                id: inserted.id,
                hs_code: inserted.hs_code,
                promo_price: Number(inserted.promo_price),
            },
        };
    } catch (err) {
        return {
            ok: false,
            error: err instanceof Error ? err.message : "Erreur serveur.",
        };
    }
}

/**
 * Met à jour le prix promo d'un hs_code dans Tableau 2
 */
export async function updatePromoItemPriceAction(input: {
    item_id: string;
    promo_id: string;
    promo_price: number;
}): Promise<ActionResult> {
    try {
        await assertMarketingAccess();
        const supabase = await createClient();

        const price = Number(input.promo_price);
        if (!Number.isFinite(price) || price < 0) {
            return { ok: false, error: "Prix promo invalide." };
        }

        const { error } = await supabase
            .from("active_promo_items")
            .update({ promo_price: price })
            .eq("id", input.item_id)
            .eq("promo_id", input.promo_id);

        if (error) return { ok: false, error: error.message };

        revalidatePath(`/marketing/promos/${input.promo_id}`);
        return { ok: true };
    } catch (err) {
        return {
            ok: false,
            error: err instanceof Error ? err.message : "Erreur serveur.",
        };
    }
}

/**
 * Retire un hs_code de Tableau 2
 */
export async function removePromoItemAction(input: {
    item_id: string;
    promo_id: string;
}): Promise<ActionResult> {
    try {
        await assertMarketingAccess();
        const supabase = await createClient();

        const { error } = await supabase
            .from("active_promo_items")
            .delete()
            .eq("id", input.item_id)
            .eq("promo_id", input.promo_id);

        if (error) return { ok: false, error: error.message };

        await syncPromoHsCodes(input.promo_id);

        revalidatePath(`/marketing/promos/${input.promo_id}`);
        revalidatePath("/marketing/promos");
        revalidatePath("/marketing");
        return { ok: true };
    } catch (err) {
        return {
            ok: false,
            error: err instanceof Error ? err.message : "Erreur serveur.",
        };
    }
}

/**
 * Change le statut d'une promo (active / paused / expired)
 */
export async function updatePromoStatusAction(
    id: string,
    status: PromoStatus
): Promise<ActionResult> {
    try {
        await assertMarketingAccess();
        const supabase = await createClient();

        const { error } = await supabase
            .from("active_promos")
            .update({ status })
            .eq("id", id);

        if (error) return { ok: false, error: error.message };

        revalidatePath(`/marketing/promos/${id}`);
        revalidatePath("/marketing/promos");
        revalidatePath("/marketing");
        return { ok: true };
    } catch (err) {
        return {
            ok: false,
            error: err instanceof Error ? err.message : "Erreur serveur.",
        };
    }
}

/**
 * Supprime une promo et tous ses active_promo_items liés
 */
export async function deletePromoAction(id: string): Promise<ActionResult> {
    try {
        await assertMarketingAccess();
        const supabase = await createClient();

        const { error: itemsErr } = await supabase
            .from("active_promo_items")
            .delete()
            .eq("promo_id", id);

        if (itemsErr) return { ok: false, error: itemsErr.message };

        const { error: promoErr } = await supabase
            .from("active_promos")
            .delete()
            .eq("id", id);

        if (promoErr) return { ok: false, error: promoErr.message };

        revalidatePath("/marketing/promos");
        revalidatePath("/marketing");
        return { ok: true };
    } catch (err) {
        return {
            ok: false,
            error: err instanceof Error ? err.message : "Erreur serveur.",
        };
    }
}