import {
    odooClient as odooJsonClient,
    type OdooDomain,
} from "@/lib/odoo/odoo-json2-client";
import { createClient } from "@/lib/supabase/server";
import {
    buildPromoImageUrl,
    getActiveShopLocations,
    slugifyPromoName,
} from "./promo-odoo";
import { OdooPosOrderLineRow, OdooPosOrderRow, OdooProductRow, OdooStockQuantRow, PromoResultHsRow, PromoResultSaleLine, PromoResultShopRow, PromoResultsResponse } from "./types";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function withRetry429<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
    let attempt = 0;
    while (true) {
        try {
            return await fn();
        } catch (err) {
            const msg = err instanceof Error ? err.message : "";
            if (msg.includes("429") && attempt < retries) {
                attempt++;
                await sleep(1500 * attempt);
                continue;
            }
            throw err;
        }
    }
}

function formatOdooLabel(val: unknown): string {
    if (!val) return "";
    if (Array.isArray(val)) return String(val[1] ?? "").trim();
    return String(val).trim();
}

const RESULTS_TTL_MS = 3 * 60 * 1000;
const resultsCache = new Map<
    string,
    { value: PromoResultsResponse; expiresAt: number }
>();
const resultsInFlight = new Map<string, Promise<PromoResultsResponse>>();

export async function getPromoCampaignResults(
    promoId: string,
    forceRefresh = false
): Promise<PromoResultsResponse> {
    const now = Date.now();
    const cached = resultsCache.get(promoId);
    if (!forceRefresh && cached && cached.expiresAt > now) {
        return cached.value;
    }

    const existingFlight = !forceRefresh
        ? resultsInFlight.get(promoId)
        : undefined;
    if (existingFlight) {
        return existingFlight;
    }

    const promise = computePromoResults(promoId)
        .then((res) => {
            resultsCache.set(promoId, {
                value: res,
                expiresAt: Date.now() + RESULTS_TTL_MS,
            });
            return res;
        })
        .finally(() => {
            resultsInFlight.delete(promoId);
        });

    resultsInFlight.set(promoId, promise);
    return promise;
}

async function computePromoResults(
    promoId: string
): Promise<PromoResultsResponse> {
    const supabase = await createClient();

    const { data: promo, error: promoErr } = await supabase
        .from("active_promos")
        .select(
            `
      id,
      promo_name,
      start_date,
      end_date,
      hs_codes,
      active_promo_items (
        hs_code,
        promo_price,
        ceo_validated_price
      )
    `
        )
        .eq("id", promoId)
        .single();

    if (promoErr || !promo) {
        throw new Error("Promotion introuvable.");
    }

    const promoSlug = slugifyPromoName(promo.promo_name);
    const startDate = promo.start_date || new Date().toISOString().slice(0, 10);
    const endDate = promo.end_date || null;

    // Map prix effectif par hs_code
    const promoPriceByHs = new Map<string, number>();
    const itemHsCodes: string[] = [];
    for (const it of promo.active_promo_items ?? []) {
        const code = it.hs_code.trim();
        if (!code) continue;
        itemHsCodes.push(code);
        const effective =
            it.ceo_validated_price !== null && it.ceo_validated_price !== undefined
                ? Number(it.ceo_validated_price)
                : Number(it.promo_price ?? 0);
        promoPriceByHs.set(code, effective);
    }

    const fallbackHsCodes = Array.from(
        new Set([...itemHsCodes, ...(promo.hs_codes ?? [])].map((c) => c.trim()).filter(Boolean))
    );

    // Mapping POS config_id -> nom boutique depuis Supabase (shops.odoo_pos_ids)
    const { data: shopsRows } = await supabase
        .from("shops")
        .select("id, name, odoo_pos_ids");

    const posIdToShop = new Map<number, string>();
    for (const s of shopsRows ?? []) {
        for (const posId of s.odoo_pos_ids ?? []) {
            posIdToShop.set(Number(posId), s.name);
        }
    }

    const { locations } = await getActiveShopLocations();
    const activeLocationIds = locations.map((l) => l.odoo_location_id);

    // 1. Chercher le tag slug dans Odoo
    let trackingSource: "odoo_tag" | "hs_codes_fallback" = "hs_codes_fallback";
    let taggedProductsCount = 0;
    let variants: OdooProductRow[] = [];

    if (promoSlug) {
        const tags = await withRetry429(() =>
            odooJsonClient.searchRead<{ id: number; name: string }>("product.tag", {
                domain: [["name", "=", promoSlug]],
                fields: ["id", "name"],
                limit: 5,
            })
        ).catch(() => []);

        if (tags.length > 0) {
            await sleep(120);
            const tagIds = tags.map((t) => t.id);
            const taggedVariants = await withRetry429(() =>
                odooJsonClient.searchRead<OdooProductRow>("product.product", {
                    domain: [["product_tag_ids", "in", tagIds]],
                    fields: [
                        "id",
                        "name",
                        "hs_code",
                        "barcode",
                        "standard_price",
                        "list_price",
                        "lst_price",
                        "categ_id",
                        "x_studio_segment",
                        "x_studio_many2one_field_Arl5D",
                        "x_studio_many2one_field_21bvh",
                        "x_studio_old_price"
                    ],
                    limit: 5000,
                })
            );

            if (taggedVariants.length > 0) {
                trackingSource = "odoo_tag";
                taggedProductsCount = taggedVariants.length;
                variants = taggedVariants;
            }
        }
    }

    // Fallback sur les hs_codes si aucun produit taggé trouvé
    if (variants.length === 0 && fallbackHsCodes.length > 0) {
        for (let i = 0; i < fallbackHsCodes.length; i += 100) {
            if (i > 0) await sleep(120);
            const batch = fallbackHsCodes.slice(i, i + 100);
            const res = await withRetry429(() =>
                odooJsonClient.searchRead<OdooProductRow>("product.product", {
                    domain: [["hs_code", "in", batch]],
                    fields: [
                        "id",
                        "name",
                        "hs_code",
                        "barcode",
                        "standard_price",
                        "list_price",
                        "lst_price",
                        "categ_id",
                        "x_studio_segment",
                        "x_studio_many2one_field_Arl5D",
                        "x_studio_many2one_field_21bvh",
                        "x_studio_old_price"
                    ],
                    limit: 5000,
                })
            );
            variants.push(...res);
        }
    }

    if (variants.length === 0) {
        return {
            promoId,
            promoName: promo.promo_name,
            promoSlug,
            trackingSource,
            taggedProductsCount,
            startDate,
            endDate,
            kpis: {
                totalQtySold: 0,
                totalRemainingStock: 0,
                sellThroughPct: 0,
                totalRevenueTtc: 0,
                totalRevenueHt: 0,
                totalCost: 0,
                totalMarginHt: 0,
                marginPct: 0,
                soldHsCount: 0,
                totalHsCount: fallbackHsCodes.length,
                ordersCount: 0,
            },
            byHsCode: [],
            byShop: [],
            recentSales: [],
            fetchedAt: new Date().toISOString(),
        };
    }

    const variantById = new Map<number, OdooProductRow>();
    for (const v of variants) {
        variantById.set(v.id, v);
    }
    const variantIds = Array.from(variantById.keys());

    // 2. Récupérer le stock restant actuel (par chunks séquentiels de 500)
    const stockByVariantId = new Map<number, number>();
    if (activeLocationIds.length > 0) {
        for (let i = 0; i < variantIds.length; i += 500) {
            await sleep(120);
            const batch = variantIds.slice(i, i + 500);
            const quants = await withRetry429(() =>
                odooJsonClient.searchRead<OdooStockQuantRow>("stock.quant", {
                    domain: [
                        ["product_id", "in", batch],
                        ["location_id", "in", activeLocationIds],
                        ["quantity", "!=", 0],
                    ],
                    fields: ["id", "product_id", "location_id", "quantity"],
                    limit: 5000,
                })
            );
            for (const q of quants) {
                const pId = Array.isArray(q.product_id) ? q.product_id[0] : 0;
                if (pId > 0) {
                    stockByVariantId.set(
                        pId,
                        (stockByVariantId.get(pId) ?? 0) + Number(q.quantity ?? 0)
                    );
                }
            }
        }
    }

    // 3. Récupérer les ventes pos.order.line sur la période de la campagne
    const startDateTime = `${startDate} 00:00:00`;
    const endDateTime = endDate ? `${endDate} 23:59:59` : null;

    const allPosLines: OdooPosOrderLineRow[] = [];
    for (let i = 0; i < variantIds.length; i += 300) {
        await sleep(120);
        const batch = variantIds.slice(i, i + 300);
        const domain: OdooDomain = [
            ["product_id", "in", batch],
            ["order_id.state", "in", ["paid", "done", "invoiced"]],
            ["order_id.date_order", ">=", startDateTime],
        ];
        if (endDateTime) {
            domain.push(["order_id.date_order", "<=", endDateTime]);
        }

        let offset = 0;
        const PAGE = 2000;
        while (true) {
            const lines = await withRetry429(() =>
                odooJsonClient.searchRead<OdooPosOrderLineRow>("pos.order.line", {
                    domain,
                    fields: [
                        "id",
                        "product_id",
                        "order_id",
                        "qty",
                        "price_unit",
                        "price_subtotal",
                        "price_subtotal_incl",
                        "create_date",
                    ],
                    limit: PAGE,
                    offset,
                })
            );
            allPosLines.push(...lines);
            if (lines.length < PAGE) break;
            offset += PAGE;
            await sleep(120);
        }
    }

    // 4. Récupérer les pos.order pour obtenir config_id (boutique) et date_order
    const orderIds = Array.from(
        new Set(
            allPosLines
                .map((l) => (Array.isArray(l.order_id) ? l.order_id[0] : 0))
                .filter((id) => id > 0)
        )
    );

    const orderById = new Map<number, OdooPosOrderRow>();
    for (let i = 0; i < orderIds.length; i += 500) {
        await sleep(120);
        const batch = orderIds.slice(i, i + 500);
        const orders = await withRetry429(() =>
            odooJsonClient.searchRead<OdooPosOrderRow>("pos.order", {
                domain: [["id", "in", batch]],
                fields: ["id", "name", "date_order", "config_id"],
                limit: 500,
            })
        );
        for (const o of orders) {
            orderById.set(o.id, o);
        }
    }

    // 5. Agrégation par HS Code, par Boutique et Journal récent
    const hsAgg = new Map<
        string,
        {
            hs_code: string;
            colors: Set<string>;
            firstColor: string;
            category: string;
            segments: Set<string>;
            brands: Set<string>;
            variantIds: Set<number>;
            costs: number[];
            remainingStock: number;
            qtySold: number;
            revenueTtc: number;
            revenueHt: number;
            totalCost: number;
            orderIds: Set<number>;
            salesByShop: Record<string, number>;
            oldPrices: number[];
        }
    >();

    // Initialiser les HS Codes présents dans les variantes (même si 0 vente)
    for (const v of variants) {
        const hsCode = (v.hs_code || "").trim() || `PROD-${v.id}`;
        const color = (
            v.x_studio_many2one_field_Arl5D ? v.x_studio_many2one_field_Arl5D[1] : ""
        ).trim();
        const categFull = v.categ_id ? v.categ_id[1] : "";
        const category = categFull.split("/").pop()?.trim() ?? "";
        const segmentLabel = formatOdooLabel(v.x_studio_segment);
        const brand = v.x_studio_many2one_field_21bvh
            ? v.x_studio_many2one_field_21bvh[1].trim()
            : "";

        if (!hsAgg.has(hsCode)) {
            hsAgg.set(hsCode, {
                hs_code: hsCode,
                colors: new Set(),
                firstColor: color,
                category,
                segments: new Set(),
                brands: new Set(),
                variantIds: new Set(),
                costs: [],
                remainingStock: 0,
                qtySold: 0,
                revenueTtc: 0,
                revenueHt: 0,
                totalCost: 0,
                orderIds: new Set(),
                salesByShop: {},
                oldPrices: []
            });
        }

        const entry = hsAgg.get(hsCode)!;
        if (color) entry.colors.add(color);
        if (!entry.firstColor && color) entry.firstColor = color;
        if (segmentLabel) entry.segments.add(segmentLabel);
        if (brand) entry.brands.add(brand);
        entry.variantIds.add(v.id);
        if (Number(v.standard_price ?? 0) > 0) {
            entry.costs.push(Number(v.standard_price));
        }
        entry.remainingStock += Math.max(0, stockByVariantId.get(v.id) ?? 0);
        if (Number(v.x_studio_old_price ?? 0) > 0) {
            entry.oldPrices.push(Number(v.x_studio_old_price));
        }
    }

    const shopAgg = new Map<
        string,
        {
            orderIds: Set<number>;
            qtySold: number;
            revenueTtc: number;
            revenueHt: number;
        }
    >();

    const recentSales: PromoResultSaleLine[] = [];
    const globalOrderIds = new Set<number>();

    for (const line of allPosLines) {
        const pId = Array.isArray(line.product_id) ? line.product_id[0] : 0;
        const oId = Array.isArray(line.order_id) ? line.order_id[0] : 0;
        const v = variantById.get(pId);
        if (!v) continue;

        const hsCode = (v.hs_code || "").trim() || `PROD-${v.id}`;
        const qty = Number(line.qty ?? 0);
        const ttc = Number(line.price_subtotal_incl ?? 0);
        const ht = Number(line.price_subtotal ?? 0);
        const unitCost = Number(v.standard_price ?? 0);

        const order = orderById.get(oId);
        const posConfigId =
            order && Array.isArray(order.config_id) ? order.config_id[0] : 0;
        const posConfigName =
            order && Array.isArray(order.config_id) ? order.config_id[1] : "";
        const shopName =
            posIdToShop.get(posConfigId) || posConfigName || "POS Inconnu";

        if (oId > 0) globalOrderIds.add(oId);

        const hEntry = hsAgg.get(hsCode);
        if (hEntry) {
            hEntry.qtySold += qty;
            hEntry.revenueTtc += ttc;
            hEntry.revenueHt += ht;
            hEntry.totalCost += qty * unitCost;
            if (oId > 0) hEntry.orderIds.add(oId);
            hEntry.salesByShop[shopName] = (hEntry.salesByShop[shopName] ?? 0) + qty;
        }

        if (!shopAgg.has(shopName)) {
            shopAgg.set(shopName, {
                orderIds: new Set(),
                qtySold: 0,
                revenueTtc: 0,
                revenueHt: 0,
            });
        }
        const sEntry = shopAgg.get(shopName)!;
        if (oId > 0) sEntry.orderIds.add(oId);
        sEntry.qtySold += qty;
        sEntry.revenueTtc += ttc;
        sEntry.revenueHt += ht;

        recentSales.push({
            lineId: line.id,
            orderName: order?.name ?? (Array.isArray(line.order_id) ? line.order_id[1] : "—"),
            dateOrder: order?.date_order ?? line.create_date,
            shopName,
            productName: v.name,
            barcode: v.barcode || "",
            hs_code: hsCode,
            qty,
            priceUnit: Number(line.price_unit ?? 0),
            totalTtc: Number(ttc.toFixed(2)),
        });
    }

    recentSales.sort((a, b) => b.dateOrder.localeCompare(a.dateOrder));

    const byHsCode: PromoResultHsRow[] = [];
    let totalQtySold = 0;
    let totalRemainingStock = 0;
    let totalRevenueTtc = 0;
    let totalRevenueHt = 0;
    let totalCost = 0;
    let soldHsCount = 0;

    hsAgg.forEach((g) => {
        const segmentStr = Array.from(g.segments).join(", ");
        const avgCost =
            g.costs.length > 0
                ? g.costs.reduce((a, b) => a + b, 0) / g.costs.length
                : 0;
        const denom = g.qtySold + g.remainingStock;
        const sellThroughPct = denom > 0 ? (g.qtySold / denom) * 100 : 0;
        const marginHt = g.revenueHt - g.totalCost;

        if (g.qtySold > 0) soldHsCount++;
        totalQtySold += g.qtySold;
        totalRemainingStock += g.remainingStock;
        totalRevenueTtc += g.revenueTtc;
        totalRevenueHt += g.revenueHt;
        totalCost += g.totalCost;

        const avgOldPrice =
            g.oldPrices.length > 0
                ? g.oldPrices.reduce((a, b) => a + b, 0) / g.oldPrices.length
                : 0;

        byHsCode.push({
            hs_code: g.hs_code,
            imageUrl: buildPromoImageUrl(g.hs_code, g.firstColor, segmentStr),
            color: Array.from(g.colors).join(", "),
            category: g.category,
            segment: segmentStr,
            brand: Array.from(g.brands).join(", ") || "—",
            variantCount: g.variantIds.size,
            promoPrice: promoPriceByHs.get(g.hs_code) ?? 0,
            costUnit: Number(avgCost.toFixed(2)),
            qtySold: Math.round(g.qtySold),
            remainingStock: Math.round(g.remainingStock),
            sellThroughPct: Number(sellThroughPct.toFixed(1)),
            revenueTtc: Number(g.revenueTtc.toFixed(2)),
            revenueHt: Number(g.revenueHt.toFixed(2)),
            totalCost: Number(g.totalCost.toFixed(2)),
            marginHt: Number(marginHt.toFixed(2)),
            ordersCount: g.orderIds.size,
            salesByShop: g.salesByShop,
            oldPrice: Number(avgOldPrice.toFixed(2)),
        });
    });

    byHsCode.sort((a, b) => b.qtySold - a.qtySold);

    const byShop: PromoResultShopRow[] = Array.from(shopAgg.entries())
        .map(([shopName, s]) => ({
            shopName,
            ordersCount: s.orderIds.size,
            qtySold: Math.round(s.qtySold),
            revenueTtc: Number(s.revenueTtc.toFixed(2)),
            revenueHt: Number(s.revenueHt.toFixed(2)),
            sharePct:
                totalRevenueTtc > 0
                    ? Number(((s.revenueTtc / totalRevenueTtc) * 100).toFixed(1))
                    : 0,
        }))
        .sort((a, b) => b.revenueTtc - a.revenueTtc);

    const totalMarginHt = totalRevenueHt - totalCost;
    const globalDenom = totalQtySold + totalRemainingStock;

    return {
        promoId,
        promoName: promo.promo_name,
        promoSlug,
        trackingSource,
        taggedProductsCount,
        startDate,
        endDate,
        kpis: {
            totalQtySold: Math.round(totalQtySold),
            totalRemainingStock: Math.round(totalRemainingStock),
            sellThroughPct:
                globalDenom > 0
                    ? Number(((totalQtySold / globalDenom) * 100).toFixed(1))
                    : 0,
            totalRevenueTtc: Number(totalRevenueTtc.toFixed(2)),
            totalRevenueHt: Number(totalRevenueHt.toFixed(2)),
            totalCost: Number(totalCost.toFixed(2)),
            totalMarginHt: Number(totalMarginHt.toFixed(2)),
            marginPct:
                totalRevenueHt > 0
                    ? Number(((totalMarginHt / totalRevenueHt) * 100).toFixed(1))
                    : 0,
            soldHsCount,
            totalHsCount: byHsCode.length,
            ordersCount: globalOrderIds.size,
        },
        byHsCode,
        byShop,
        recentSales: recentSales.slice(0, 300),
        fetchedAt: new Date().toISOString(),
    };
}