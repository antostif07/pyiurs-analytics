import {
    odooClient as odooJsonClient,
} from "@/lib/odoo/odoo-json2-client";
import { createClient } from "@/lib/supabase/server";

export interface ActiveShopLocation {
    odoo_location_id: number;
    shop_id: string;
    shop_name: string;
}

export interface CatalogFilterOptions {
    shops: Array<{ id: string; name: string }>;
    categories: string[];
    segments: string[];
    brands: string[];
}

export interface CatalogHsRow {
    rowKey: string;
    hs_code: string;
    color: string;
    category: string;
    segment: string;
    brand: string;
    productNames: string;
    imageUrl: string;
    createDate: string | null;
    cost: number;
    currentPrice: number;
    displayPrice: number;
    totalStock: number;
    stockByShop: Record<string, number>;
    variantCount: number;
    productIds: number[];
}

export interface FullCatalogResponse {
    rows: CatalogHsRow[];
    filterOptions: CatalogFilterOptions;
    fetchedAt: string;
}

export interface PromoExportProductRow {
    id_externe: string;
    id_externe_template: string;
    product_id: number;
    barcode: string;
    name: string;
    hs_code: string;
    color: string;
    cost: number;
    ancien_prix: number;
    prix_promo: number;
    tags: string;
    stock?: number;
}

interface OdooProductVariant {
    id: number;
    name: string;
    product_tmpl_id: [number, string] | false;
    hs_code: string | false;
    list_price: number;
    lst_price?: number;
    standard_price: number;
    barcode: string | false;
    categ_id: [number, string] | false;
    product_tag_ids?: number[];
    x_studio_segment?: [number, string] | string | false;
    x_studio_many2one_field_Arl5D: [number, string] | false;
    x_studio_many2one_field_21bvh: [number, string] | false;
    create_date?: string | false;
}

interface OdooStockQuant {
    id: number;
    product_id: [number, string];
    location_id: [number, string];
    quantity: number;
}

interface OdooIrModelData {
    res_id: number;
    module: string | false;
    name: string;
}

// ─────────────────────────────────────────────────────────────
// Anti-429 & Cache serveur
// ─────────────────────────────────────────────────────────────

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

const CATALOG_TTL_MS = 5 * 60 * 1000;
let fullCatalogCache: { value: FullCatalogResponse; expiresAt: number } | null =
    null;
let fullCatalogInFlight: Promise<FullCatalogResponse> | null = null;

// ─────────────────────────────────────────────────────────────
// Helpers dates / format / URLs / slug
// ─────────────────────────────────────────────────────────────

function parseOdooDateMs(val: string): number {
    const iso = val.includes("T") ? val : `${val.replace(" ", "T")}Z`;
    const t = Date.parse(iso);
    return Number.isNaN(t) ? Date.parse(val) : t;
}

function pickOldestDate(
    current: string | null,
    candidate: string | false | undefined
): string | null {
    if (!candidate || typeof candidate !== "string") return current;
    const trimmed = candidate.trim();
    if (!trimmed) return current;
    if (!current) return trimmed;
    const curMs = parseOdooDateMs(current);
    const candMs = parseOdooDateMs(trimmed);
    if (Number.isNaN(candMs)) return current;
    if (Number.isNaN(curMs)) return trimmed;
    return candMs < curMs ? trimmed : current;
}

function formatOdooFieldLabel(val: unknown): string {
    if (!val) return "";
    if (Array.isArray(val)) return String(val[1] ?? "").trim();
    return String(val).trim();
}

export function slugifyPromoName(name: string): string {
    return name
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
}

export function buildPromoImageUrl(
    hsCode: string,
    color: string,
    segment = ""
): string {
    const base =
        process.env.FTP_REMOTE_DIR ??
        process.env.NEXT_PUBLIC_IMAGES_DIR ??
        "images.bybkm.fr";
    const cleanBase = base.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
    const sanitize = (v: string) => v.trim().replace(/[\s/,]/g, "_");
    const cleanHs = sanitize(hsCode);

    if (segment.trim().toLowerCase().includes("beauty")) {
        return `http://${cleanBase}/${cleanHs}_.jpg`;
    }

    const cleanColor = sanitize(color);
    const fileName = cleanColor
        ? `${cleanHs}_${cleanColor}.jpg`
        : `${cleanHs}_.jpg`;
    return `http://${cleanBase}/${fileName}`;
}

// ─────────────────────────────────────────────────────────────
// Emplacements boutiques actifs (Supabase)
// ─────────────────────────────────────────────────────────────

export async function getActiveShopLocations(): Promise<{
    locations: ActiveShopLocation[];
    shops: Array<{ id: string; name: string }>;
}> {
    const supabase = await createClient();
    const { data, error } = await supabase
        .from("shop_locations")
        .select("odoo_location_id, shop_id, shops(id, name)")
        .eq("is_active", true)
        .order("sort_order", { ascending: true });

    if (error) {
        console.error("Erreur shop_locations:", error.message);
        return { locations: [], shops: [] };
    }

    const shopsMap = new Map<string, string>();
    const locations: ActiveShopLocation[] = [];

    for (const row of data ?? []) {
        const shopObj = Array.isArray(row.shops) ? row.shops[0] : row.shops;
        const shopName = shopObj?.name ?? "Boutique";
        shopsMap.set(row.shop_id, shopName);
        locations.push({
            odoo_location_id: row.odoo_location_id,
            shop_id: row.shop_id,
            shop_name: shopName,
        });
    }

    const shops = Array.from(shopsMap.entries()).map(([id, name]) => ({
        id,
        name,
    }));
    return { locations, shops };
}

// ─────────────────────────────────────────────────────────────
// Catalogue global (stock > 0 uniquement, batches rapides sans jointures)
// ─────────────────────────────────────────────────────────────

export async function getFullStockedCatalog(
    forceRefresh = false
): Promise<FullCatalogResponse> {
    const now = Date.now();
    if (!forceRefresh && fullCatalogCache && fullCatalogCache.expiresAt > now) {
        return fullCatalogCache.value;
    }

    if (!forceRefresh && fullCatalogInFlight) {
        return fullCatalogInFlight;
    }

    const promise = (async (): Promise<FullCatalogResponse> => {
        const { locations, shops } = await getActiveShopLocations();
        const locationIds = locations.map((l) => l.odoo_location_id);
        const locationToShop = new Map<number, string>(
            locations.map((l) => [l.odoo_location_id, l.shop_name])
        );

        if (locationIds.length === 0) {
            return {
                rows: [],
                filterOptions: { shops: [], categories: [], segments: [], brands: [] },
                fetchedAt: new Date().toISOString(),
            };
        }

        // 1. Fetch stock.quant sans jointures product_id.* par batches de 2000
        const QUANT_BATCH = 2000;
        const MAX_QUANT_PAGES = 25;
        const stockByVariant = new Map<
            number,
            { total: number; byShop: Record<string, number> }
        >();

        for (let pageIdx = 0; pageIdx < MAX_QUANT_PAGES; pageIdx++) {
            if (pageIdx > 0) await sleep(120);
            const batch = await withRetry429(() =>
                odooJsonClient.searchRead<OdooStockQuant>("stock.quant", {
                    domain: [
                        ["location_id", "in", locationIds],
                        ["quantity", "!=", 0],
                    ],
                    fields: ["id", "product_id", "location_id", "quantity"],
                    order: "id asc",
                    limit: QUANT_BATCH,
                    offset: pageIdx * QUANT_BATCH,
                })
            );

            for (const q of batch) {
                const pId = Array.isArray(q.product_id) ? q.product_id[0] : 0;
                const locId = Array.isArray(q.location_id) ? q.location_id[0] : 0;
                const qty = Number(q.quantity ?? 0);
                if (pId <= 0 || locId <= 0 || qty === 0) continue;

                const shopName = locationToShop.get(locId);
                if (!shopName) continue;

                const entry = stockByVariant.get(pId) ?? { total: 0, byShop: {} };
                entry.total += qty;
                entry.byShop[shopName] = (entry.byShop[shopName] ?? 0) + qty;
                stockByVariant.set(pId, entry);
            }

            if (batch.length < QUANT_BATCH) break;
        }

        const allVariantIds = Array.from(stockByVariant.entries())
            .filter(([, s]) => s.total !== 0)
            .map(([id]) => id);

        if (allVariantIds.length === 0) {
            return {
                rows: [],
                filterOptions: { shops, categories: [], segments: [], brands: [] },
                fetchedAt: new Date().toISOString(),
            };
        }

        // 2. Fetch séquentiel des variantes avec filtres hs_code / active / type
        const CHUNK_SIZE = 1000;
        const variants: OdooProductVariant[] = [];

        for (let i = 0; i < allVariantIds.length; i += CHUNK_SIZE) {
            if (i > 0) await sleep(120);
            const chunk = allVariantIds.slice(i, i + CHUNK_SIZE);
            const batch = await withRetry429(() =>
                odooJsonClient.searchRead<OdooProductVariant>("product.product", {
                    domain: [
                        ["id", "in", chunk],
                        ["hs_code", "!=", false],
                        ["hs_code", "!=", ""],
                        ["active", "=", true],
                        ["type", "=", "consu"],
                    ],
                    fields: [
                        "id",
                        "name",
                        "product_tmpl_id",
                        "hs_code",
                        "list_price",
                        "lst_price",
                        "standard_price",
                        "barcode",
                        "categ_id",
                        "x_studio_segment",
                        "x_studio_many2one_field_Arl5D",
                        "x_studio_many2one_field_21bvh",
                        "create_date",
                    ],
                    limit: CHUNK_SIZE,
                })
            );
            variants.push(...batch);
        }

        // 3. Agrégation par (hs_code + couleur)
        const grouped = new Map<
            string,
            {
                hs_code: string;
                color: string;
                category: string;
                segments: Set<string>;
                brands: Set<string>;
                names: Set<string>;
                costs: number[];
                prices: number[];
                totalStock: number;
                stockByShop: Record<string, number>;
                productIds: number[];
            }
        >();

        const totalByHsCode = new Map<string, number>();
        const oldestDateByHsCode = new Map<string, string | null>();
        const categoriesSet = new Set<string>();
        const segmentsSet = new Set<string>();
        const brandsSet = new Set<string>();

        for (const v of variants) {
            const hsCode = (v.hs_code || "").trim();
            if (!hsCode) continue;

            const varStock = stockByVariant.get(v.id);
            if (!varStock) continue;

            totalByHsCode.set(hsCode, (totalByHsCode.get(hsCode) ?? 0) + varStock.total);
            oldestDateByHsCode.set(
                hsCode,
                pickOldestDate(oldestDateByHsCode.get(hsCode) ?? null, v.create_date)
            );

            const color = (
                v.x_studio_many2one_field_Arl5D ? v.x_studio_many2one_field_Arl5D[1] : ""
            ).trim();
            const rowKey = `${hsCode}__${color}`;
            const categFull = v.categ_id ? v.categ_id[1] : "";
            const category = categFull.split("/").pop()?.trim() ?? "";
            const segmentLabel = formatOdooFieldLabel(v.x_studio_segment);
            const brand = v.x_studio_many2one_field_21bvh
                ? v.x_studio_many2one_field_21bvh[1].trim()
                : "";
            const price = Number(v.lst_price ?? v.list_price ?? 0);
            const cost = Number(v.standard_price ?? 0);

            if (!grouped.has(rowKey)) {
                grouped.set(rowKey, {
                    hs_code: hsCode,
                    color,
                    category,
                    segments: new Set(),
                    brands: new Set(),
                    names: new Set(),
                    costs: [],
                    prices: [],
                    totalStock: 0,
                    stockByShop: {},
                    productIds: [],
                });
            }

            const g = grouped.get(rowKey)!;
            if (segmentLabel) g.segments.add(segmentLabel);
            if (brand) g.brands.add(brand);
            if (v.name) g.names.add(v.name);
            if (cost > 0) g.costs.push(cost);
            if (price > 0) g.prices.push(price);

            g.totalStock += varStock.total;
            for (const [shop, qty] of Object.entries(varStock.byShop)) {
                g.stockByShop[shop] = (g.stockByShop[shop] ?? 0) + qty;
            }
            g.productIds.push(v.id);
        }

        const rows: CatalogHsRow[] = [];
        grouped.forEach((g, rowKey) => {
            const hsTotal = totalByHsCode.get(g.hs_code) ?? 0;
            if (hsTotal <= 0 || g.totalStock <= 0) return;

            const avgCost =
                g.costs.length > 0
                    ? g.costs.reduce((a, b) => a + b, 0) / g.costs.length
                    : 0;
            const avgPrice =
                g.prices.length > 0
                    ? g.prices.reduce((a, b) => a + b, 0) / g.prices.length
                    : 0;

            const segmentStr = Array.from(g.segments).join(", ");
            const brandStr = Array.from(g.brands).join(", ") || "—";

            if (g.category) categoriesSet.add(g.category);
            g.segments.forEach((s) => segmentsSet.add(s));
            g.brands.forEach((b) => brandsSet.add(b));

            const roundedStockByShop: Record<string, number> = {};
            for (const [shop, qty] of Object.entries(g.stockByShop)) {
                roundedStockByShop[shop] = Math.round(qty);
            }

            rows.push({
                rowKey,
                hs_code: g.hs_code,
                color: g.color,
                category: g.category,
                segment: segmentStr,
                brand: brandStr,
                productNames: Array.from(g.names).join(" | "),
                imageUrl: buildPromoImageUrl(g.hs_code, g.color, segmentStr),
                createDate: oldestDateByHsCode.get(g.hs_code) ?? null,
                cost: Number(avgCost.toFixed(2)),
                currentPrice: Number(avgPrice.toFixed(2)),
                displayPrice: Number((avgPrice * 1.25).toFixed(2)),
                totalStock: Math.round(g.totalStock),
                stockByShop: roundedStockByShop,
                variantCount: g.productIds.length,
                productIds: g.productIds,
            });
        });

        rows.sort((a, b) =>
            a.hs_code === b.hs_code
                ? a.color.localeCompare(b.color)
                : a.hs_code.localeCompare(b.hs_code)
        );

        const payload: FullCatalogResponse = {
            rows,
            filterOptions: {
                shops,
                categories: Array.from(categoriesSet).sort((a, b) => a.localeCompare(b)),
                segments: Array.from(segmentsSet).sort((a, b) => a.localeCompare(b)),
                brands: Array.from(brandsSet).sort((a, b) => a.localeCompare(b)),
            },
            fetchedAt: new Date().toISOString(),
        };

        fullCatalogCache = {
            value: payload,
            expiresAt: Date.now() + CATALOG_TTL_MS,
        };

        return payload;
    })();

    fullCatalogInFlight = promise;
    try {
        return await promise;
    } finally {
        fullCatalogInFlight = null;
    }
}

// ─────────────────────────────────────────────────────────────
// Détails Odoo pour les hs_codes de Tab 2 absents du cache catalogue
// ─────────────────────────────────────────────────────────────

export async function getOdooDetailsByHsCodes(
    hsCodes: string[]
): Promise<Map<string, CatalogHsRow[]>> {
    const result = new Map<string, CatalogHsRow[]>();
    const cleanCodes = Array.from(
        new Set(hsCodes.map((c) => c.trim()).filter(Boolean))
    );
    if (cleanCodes.length === 0) return result;

    const { locations } = await getActiveShopLocations();
    const locationIds = locations.map((l) => l.odoo_location_id);
    const locationToShop = new Map<number, string>(
        locations.map((l) => [l.odoo_location_id, l.shop_name])
    );

    const CHUNK_SIZE = 100;
    const allVariants: OdooProductVariant[] = [];

    for (let i = 0; i < cleanCodes.length; i += CHUNK_SIZE) {
        if (i > 0) await sleep(150);
        const batch = cleanCodes.slice(i, i + CHUNK_SIZE);
        const variants = await withRetry429(() =>
            odooJsonClient.searchRead<OdooProductVariant>("product.product", {
                domain: [
                    ["hs_code", "in", batch],
                    ["active", "=", true],
                ],
                fields: [
                    "id",
                    "name",
                    "product_tmpl_id",
                    "hs_code",
                    "list_price",
                    "lst_price",
                    "standard_price",
                    "barcode",
                    "categ_id",
                    "x_studio_segment",
                    "x_studio_many2one_field_Arl5D",
                    "x_studio_many2one_field_21bvh",
                    "create_date",
                ],
                limit: 3000,
            })
        );
        allVariants.push(...variants);
    }

    const variantIds = allVariants.map((v) => v.id);
    const allQuants: OdooStockQuant[] = [];

    if (variantIds.length > 0 && locationIds.length > 0) {
        for (let i = 0; i < variantIds.length; i += 500) {
            if (i > 0) await sleep(150);
            const batch = variantIds.slice(i, i + 500);
            const quants = await withRetry429(() =>
                odooJsonClient.searchRead<OdooStockQuant>("stock.quant", {
                    domain: [
                        ["product_id", "in", batch],
                        ["location_id", "in", locationIds],
                    ],
                    fields: ["id", "product_id", "location_id", "quantity"],
                    limit: 5000,
                })
            );
            allQuants.push(...quants);
        }
    }

    const stockByVariant = new Map<
        number,
        { total: number; byShop: Record<string, number> }
    >();
    for (const q of allQuants) {
        const productId = q.product_id?.[0];
        const locId = q.location_id?.[0];
        if (!productId || !locId) continue;
        const shopName = locationToShop.get(locId);
        if (!shopName) continue;

        const entry = stockByVariant.get(productId) ?? { total: 0, byShop: {} };
        const qty = Number(q.quantity ?? 0);
        entry.total += qty;
        entry.byShop[shopName] = (entry.byShop[shopName] ?? 0) + qty;
        stockByVariant.set(productId, entry);
    }

    const grouped = new Map<
        string,
        {
            hs_code: string;
            color: string;
            category: string;
            segments: Set<string>;
            brands: Set<string>;
            names: Set<string>;
            costs: number[];
            prices: number[];
            totalStock: number;
            stockByShop: Record<string, number>;
            productIds: number[];
        }
    >();

    const oldestDateByHsCode = new Map<string, string | null>();

    for (const v of allVariants) {
        const hsCode = (v.hs_code || "").trim();
        if (!hsCode) continue;

        oldestDateByHsCode.set(
            hsCode,
            pickOldestDate(oldestDateByHsCode.get(hsCode) ?? null, v.create_date)
        );

        const color = (
            v.x_studio_many2one_field_Arl5D ? v.x_studio_many2one_field_Arl5D[1] : ""
        ).trim();
        const rowKey = `${hsCode}__${color}`;
        const categFull = v.categ_id ? v.categ_id[1] : "";
        const category = categFull.split("/").pop()?.trim() ?? "";
        const segmentLabel = formatOdooFieldLabel(v.x_studio_segment);
        const brand = v.x_studio_many2one_field_21bvh
            ? v.x_studio_many2one_field_21bvh[1]
            : "";
        const price = Number(v.lst_price ?? v.list_price ?? 0);
        const cost = Number(v.standard_price ?? 0);
        const varStock = stockByVariant.get(v.id);

        if (!grouped.has(rowKey)) {
            grouped.set(rowKey, {
                hs_code: hsCode,
                color,
                category,
                segments: new Set(),
                brands: new Set(),
                names: new Set(),
                costs: [],
                prices: [],
                totalStock: 0,
                stockByShop: {},
                productIds: [],
            });
        }

        const g = grouped.get(rowKey)!;
        if (segmentLabel) g.segments.add(segmentLabel);
        if (brand) g.brands.add(brand);
        if (v.name) g.names.add(v.name);
        if (cost > 0) g.costs.push(cost);
        if (price > 0) g.prices.push(price);
        g.productIds.push(v.id);

        if (varStock) {
            g.totalStock += varStock.total;
            for (const [shop, qty] of Object.entries(varStock.byShop)) {
                g.stockByShop[shop] = (g.stockByShop[shop] ?? 0) + qty;
            }
        }
    }

    grouped.forEach((g, rowKey) => {
        const avgCost =
            g.costs.length > 0
                ? g.costs.reduce((a, b) => a + b, 0) / g.costs.length
                : 0;
        const avgPrice =
            g.prices.length > 0
                ? g.prices.reduce((a, b) => a + b, 0) / g.prices.length
                : 0;
        const segmentStr = Array.from(g.segments).join(", ");

        const row: CatalogHsRow = {
            rowKey,
            hs_code: g.hs_code,
            color: g.color,
            category: g.category,
            segment: segmentStr,
            brand: Array.from(g.brands).join(", ") || "—",
            productNames: Array.from(g.names).join(" | "),
            imageUrl: buildPromoImageUrl(g.hs_code, g.color, segmentStr),
            createDate: oldestDateByHsCode.get(g.hs_code) ?? null,
            cost: Number(avgCost.toFixed(2)),
            currentPrice: Number(avgPrice.toFixed(2)),
            displayPrice: Number((avgPrice * 1.25).toFixed(2)),
            totalStock: Math.round(g.totalStock),
            stockByShop: g.stockByShop,
            variantCount: g.productIds.length,
            productIds: g.productIds,
        };

        const list = result.get(row.hs_code) ?? [];
        list.push(row);
        result.set(row.hs_code, list);
    });

    return result;
}

// ─────────────────────────────────────────────────────────────
// Export Excel (tous ou disponibles uniquement, priorité prix CEO)
// ─────────────────────────────────────────────────────────────

export async function getExportProductsByHsCodes(
    items: Array<{
        hs_code: string;
        promo_price: number;
        ceo_validated_price?: number | null;
    }>,
    promoName: string,
    options: { onlyAvailable?: boolean } = {}
): Promise<PromoExportProductRow[]> {
    const { onlyAvailable = false } = options;

    const priceByHs = new Map<string, number>();
    for (const item of items) {
        const code = item.hs_code.trim();
        if (!code) continue;
        const effectivePrice =
            item.ceo_validated_price !== null &&
                item.ceo_validated_price !== undefined
                ? Number(item.ceo_validated_price)
                : Number(item.promo_price ?? 0);
        priceByHs.set(code, effectivePrice);
    }

    const hsCodes = Array.from(priceByHs.keys());
    if (hsCodes.length === 0) return [];

    const promoSlug = slugifyPromoName(promoName);

    const CHUNK_SIZE = 100;
    let variants: OdooProductVariant[] = [];

    for (let i = 0; i < hsCodes.length; i += CHUNK_SIZE) {
        if (i > 0) await sleep(150);
        const batch = hsCodes.slice(i, i + CHUNK_SIZE);
        const res = await withRetry429(() =>
            odooJsonClient.searchRead<OdooProductVariant>("product.product", {
                domain: [
                    ["hs_code", "in", batch],
                    ["active", "=", true],
                ],
                fields: [
                    "id",
                    "name",
                    "product_tmpl_id",
                    "hs_code",
                    "list_price",
                    "lst_price",
                    "standard_price",
                    "barcode",
                    "product_tag_ids",
                    "x_studio_many2one_field_Arl5D",
                ],
                order: "hs_code asc, name asc",
                limit: 5000,
            })
        );
        variants.push(...res);
    }

    if (variants.length === 0) return [];

    const stockByProductId = new Map<number, number>();
    if (onlyAvailable) {
        const { locations } = await getActiveShopLocations();
        const locationIds = locations.map((l) => l.odoo_location_id);
        if (locationIds.length === 0) return [];

        const rawVariantIds = variants.map((v) => v.id);
        for (let i = 0; i < rawVariantIds.length; i += 500) {
            await sleep(150);
            const batch = rawVariantIds.slice(i, i + 500);
            const quants = await withRetry429(() =>
                odooJsonClient.searchRead<OdooStockQuant>("stock.quant", {
                    domain: [
                        ["product_id", "in", batch],
                        ["location_id", "in", locationIds],
                        ["quantity", "!=", 0],
                    ],
                    fields: ["id", "product_id", "location_id", "quantity"],
                    limit: 5000,
                })
            );

            for (const q of quants) {
                const pId = Array.isArray(q.product_id) ? q.product_id[0] : 0;
                const qty = Number(q.quantity ?? 0);
                if (pId > 0) {
                    stockByProductId.set(pId, (stockByProductId.get(pId) ?? 0) + qty);
                }
            }
        }

        variants = variants.filter((v) => (stockByProductId.get(v.id) ?? 0) > 0);
        if (variants.length === 0) return [];
    }

    const productIds = variants.map((v) => v.id);
    const templateIds = Array.from(
        new Set(
            variants
                .map((v) => (v.product_tmpl_id ? v.product_tmpl_id[0] : 0))
                .filter((id) => id > 0)
        )
    );
    const allTagIds = Array.from(
        new Set(
            variants.flatMap((v) =>
                Array.isArray(v.product_tag_ids) ? v.product_tag_ids : []
            )
        )
    );

    const fetchExternalIds = async (model: string, ids: number[]) => {
        const map = new Map<number, string>();
        for (let i = 0; i < ids.length; i += 500) {
            await sleep(150);
            const batch = ids.slice(i, i + 500);
            const records = await withRetry429(() =>
                odooJsonClient.searchRead<OdooIrModelData>("ir.model.data", {
                    domain: [
                        ["model", "=", model],
                        ["res_id", "in", batch],
                    ],
                    fields: ["res_id", "module", "name"],
                    limit: 5000,
                })
            );
            for (const r of records) {
                if (!map.has(r.res_id)) {
                    const full = r.module ? `${r.module}.${r.name}` : r.name;
                    map.set(r.res_id, full);
                }
            }
        }
        return map;
    };

    const productExtMap = await fetchExternalIds("product.product", productIds);
    const templateExtMap = await fetchExternalIds("product.template", templateIds);

    const tagNameById = new Map<number, string>();
    if (allTagIds.length > 0) {
        for (let i = 0; i < allTagIds.length; i += 500) {
            await sleep(150);
            const batch = allTagIds.slice(i, i + 500);
            const tags = await withRetry429(() =>
                odooJsonClient.searchRead<{ id: number; name: string }>("product.tag", {
                    domain: [["id", "in", batch]],
                    fields: ["id", "name"],
                    limit: 1000,
                })
            ).catch((err) => {
                console.error("Erreur chargement product.tag:", err);
                return [];
            });
            for (const t of tags) {
                if (t.name) tagNameById.set(t.id, t.name.trim());
            }
        }
    }

    return variants.map((v) => {
        const hsCode = (v.hs_code || "").trim();
        const tmplId = v.product_tmpl_id ? v.product_tmpl_id[0] : 0;
        const rawOdooPrice = Number(v.lst_price ?? v.list_price ?? 0);
        const promoPriceInput = priceByHs.get(hsCode) ?? 0;

        const existingTagNames = (v.product_tag_ids ?? [])
            .map((tid) => tagNameById.get(tid))
            .filter((n): n is string => Boolean(n));

        const mergedTags = Array.from(
            new Set(promoSlug ? [...existingTagNames, promoSlug] : existingTagNames)
        );

        return {
            id_externe: productExtMap.get(v.id) ?? "",
            id_externe_template: tmplId ? templateExtMap.get(tmplId) ?? "" : "",
            product_id: v.id,
            barcode: v.barcode || "",
            name: v.name,
            hs_code: hsCode,
            color: v.x_studio_many2one_field_Arl5D
                ? v.x_studio_many2one_field_Arl5D[1]
                : "",
            cost: Number(Number(v.standard_price ?? 0).toFixed(2)),
            ancien_prix: Number((rawOdooPrice * 1.25).toFixed(2)),
            prix_promo: Number((promoPriceInput / 1.25).toFixed(4)),
            tags: mergedTags.join(", "),
            ...(onlyAvailable
                ? { stock: Math.round(stockByProductId.get(v.id) ?? 0) }
                : {}),
        };
    });
}