"use server";

import { revalidatePath } from "next/cache";
import { createClient, getServerAuth } from "@/lib/supabase/server";

export type PromoStatus = "active" | "paused" | "expired";

export type PromoItemInput = {
    hs_code: string;
    promo_price: number;
    ceo_validated_price?: number | null;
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

        const initialStock = Math.max(
            0,
            Math.round(Number(input.initial_stock ?? 0) || 0)
        );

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

export type SavePromotionInput =
    | FormData
    | {
        id?: string;
        promo_name?: string;
        name?: string;
        start_date?: string;
        startDate?: string;
        end_date?: string | null;
        endDate?: string | null;
        discount_percent?: number;
        discountPercent?: number;
        initial_stock?: number;
        initialStock?: number;
        status?: PromoStatus;
    };

/**
 * Alias compatible objet ou FormData pour création / mise à jour
 */
export async function savePromotion(input: SavePromotionInput) {
    try {
        await assertMarketingAccess();
        const supabase = await createClient();

        const getStr = (keys: string[]) => {
            if (input instanceof FormData) {
                for (const k of keys) {
                    const val = input.get(k);
                    if (typeof val === "string" && val.trim()) return val.trim();
                }
                return "";
            }
            for (const k of keys) {
                const val = (input as Record<string, unknown>)[k];
                if (typeof val === "string" && val.trim()) return val.trim();
            }
            return "";
        };

        const getNum = (keys: string[], fallback: number) => {
            if (input instanceof FormData) {
                for (const k of keys) {
                    const val = input.get(k);
                    if (val !== null && val !== "") {
                        const n = Number(val);
                        if (Number.isFinite(n)) return n;
                    }
                }
                return fallback;
            }
            for (const k of keys) {
                const val = (input as Record<string, unknown>)[k];
                if (val !== undefined && val !== null && val !== "") {
                    const n = Number(val);
                    if (Number.isFinite(n)) return n;
                }
            }
            return fallback;
        };

        const id = getStr(["id"]) || undefined;
        const promoName = getStr(["promo_name", "name"]);
        if (!promoName) {
            return {
                ok: false as const,
                success: false as const,
                error: "Le nom de la promotion est obligatoire.",
            };
        }

        const startDate =
            getStr(["start_date", "startDate"]) ||
            new Date().toISOString().slice(0, 10);
        const rawEnd = getStr(["end_date", "endDate"]);
        const endDate = rawEnd || null;

        if (endDate && endDate < startDate) {
            return {
                ok: false as const,
                success: false as const,
                error: "La date de fin doit être postérieure à la date de début.",
            };
        }

        const rawDiscount = Math.round(
            getNum(["discount_percent", "discountPercent"], 1)
        );
        const discountPercent = Math.min(100, Math.max(1, rawDiscount));
        const initialStock = Math.max(
            0,
            Math.round(getNum(["initial_stock", "initialStock"], 0))
        );
        const status = (getStr(["status"]) || "active") as PromoStatus;

        if (id) {
            const { error } = await supabase
                .from("active_promos")
                .update({
                    promo_name: promoName,
                    start_date: startDate,
                    end_date: endDate,
                    discount_percent: discountPercent,
                    initial_stock: initialStock,
                    status,
                })
                .eq("id", id);

            if (error) {
                return {
                    ok: false as const,
                    success: false as const,
                    error: error.message,
                };
            }

            revalidatePath(`/marketing/promos/${id}`);
            revalidatePath("/marketing/promos");
            revalidatePath("/marketing");
            return { ok: true as const, success: true as const, id, data: { id } };
        }

        const { data, error } = await supabase
            .from("active_promos")
            .insert({
                promo_name: promoName,
                start_date: startDate,
                end_date: endDate,
                discount_percent: discountPercent,
                initial_stock: initialStock,
                status,
                hs_codes: [],
                product_ids: [],
            })
            .select("id")
            .single();

        if (error || !data) {
            return {
                ok: false as const,
                success: false as const,
                error: error?.message ?? "Impossible de créer la promotion.",
            };
        }

        revalidatePath("/marketing/promos");
        revalidatePath("/marketing");
        return {
            ok: true as const,
            success: true as const,
            id: data.id,
            data: { id: data.id },
        };
    } catch (err) {
        return {
            ok: false as const,
            success: false as const,
            error: err instanceof Error ? err.message : "Erreur serveur.",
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
 * Ajoute un hs_code dans active_promo_items (Tab 1 -> Tab 2)
 */
export async function addPromoItemAction(input: {
    promo_id: string;
    hs_code: string;
    promo_price?: number;
    product_ids?: number[];
}): Promise<
    ActionResult<{
        id: string;
        hs_code: string;
        promo_price: number;
        ceo_validated_price: number | null;
    }>
> {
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
                ceo_validated_price: null,
            })
            .select("id, hs_code, promo_price, ceo_validated_price")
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
                ceo_validated_price:
                    inserted.ceo_validated_price !== null &&
                        inserted.ceo_validated_price !== undefined
                        ? Number(inserted.ceo_validated_price)
                        : null,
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
 * Met à jour le Prix Marketing (promo_price) d'un hs_code dans Tab 2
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
            return { ok: false, error: "Prix marketing invalide." };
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
 * Met à jour le Prix Validé CEO (ceo_validated_price) d'un hs_code dans Tab 2
 * null = utilise le Prix Marketing à l'export Excel
 */
export async function updatePromoItemCeoPriceAction(input: {
    item_id: string;
    promo_id: string;
    ceo_validated_price: number | null;
}): Promise<ActionResult> {
    try {
        await assertMarketingAccess();
        const supabase = await createClient();

        let cleanPrice: number | null = null;
        if (input.ceo_validated_price !== null) {
            const parsed = Number(input.ceo_validated_price);
            if (!Number.isFinite(parsed) || parsed < 0) {
                return { ok: false, error: "Prix CEO invalide." };
            }
            cleanPrice = parsed;
        }

        const { error } = await supabase
            .from("active_promo_items")
            .update({ ceo_validated_price: cleanPrice })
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
 * Retire un hs_code de Tab 2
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