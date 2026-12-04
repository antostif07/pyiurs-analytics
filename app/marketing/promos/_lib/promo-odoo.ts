import {
    odooClient as odooJsonClient,
    type OdooDomain,
} from "@/lib/odoo/odoo-json2-client";
import { createClient } from "@/lib/supabase/server";

export interface ActiveShopLocation {
    odoo_location_id: number;
    shop_id: string;
    shop_name: string;
}

export interface CatalogFilterOptions {
    shops: Array<{ id: string; name: string }>;
    categories: Array<{ id: number; label: string }>;
    segments: Array<{ value: string; label: string }>;
    brands: Array<{ id: number; label: string }>;
}

export interface CatalogHsRow {
    rowKey: string;
    hs_code: string;
    color: string;
    category: string;
    segment: string;
    brand: string;
    imageUrl: string;
    createDate: string | null;
    cost: number;
    currentPrice: number;
    totalStock: number;
    stockByShop: Record<string, number>;
    variantCount: number;
    productIds: number[];
}

export interface CatalogPageResult {
    rows: CatalogHsRow[];
    page: number;
    pageSize: number;
    hasNext: boolean;
    totalHsCodes: number;
    totalPages: number;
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
    x_studio_many2one_field_Arl5D: [number, string] | false; // Couleur
    x_studio_many2one_field_21bvh: [number, string] | false; // Marque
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
// Helpers anti-429 (séquentiel + pause + cache TTL + dedup)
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

interface CacheEntry<T> {
    value: T;
    expiresAt: number;
}

const FILTER_TTL_MS = 5 * 60 * 1000; // 5 min
const CATALOG_TTL_MS = 3 * 60 * 1000; // 3 min

let filterOptionsCache: CacheEntry<CatalogFilterOptions> | null = null;
let filterOptionsInFlight: Promise<CatalogFilterOptions> | null = null;

type CachedCatalogRow = CatalogHsRow & { searchBlob: string };
const catalogCache = new Map<string, CacheEntry<CachedCatalogRow[]>>();
const catalogInFlight = new Map<string, Promise<CachedCatalogRow[]>>();

// ─────────────────────────────────────────────────────────────
// Helpers formatage / dates / URLs / slug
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

/**
 * Construit l'URL FTP/HTTP de la photo :
 * FTP_REMOTE_DIR/hs_code_couleur.jpg en remplaçant espaces, /, , par _
 */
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

    // Pour Beauty : uniquement hs_code avec "_" (ex: 3304_.jpg)
    if (segment.trim().toLowerCase().includes("beauty")) {
        return `http://${cleanBase}/${cleanHs}_.jpg`;
    }

    const cleanColor = sanitize(color);
    const fileName = cleanColor ? `${cleanHs}_${cleanColor}.jpg` : `${cleanHs}_.jpg`;
    return `http://${cleanBase}/${fileName}`;
}

// ─────────────────────────────────────────────────────────────
// Emplacements boutiques Supabase & options de filtres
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

export async function getCatalogFilterOptions(
    forceRefresh = false
): Promise<CatalogFilterOptions> {
    const now = Date.now();
    if (!forceRefresh && filterOptionsCache && filterOptionsCache.expiresAt > now) {
        return filterOptionsCache.value;
    }

    if (!forceRefresh && filterOptionsInFlight) {
        return filterOptionsInFlight;
    }

    const promise = (async (): Promise<CatalogFilterOptions> => {
        const { shops } = await getActiveShopLocations();

        const categoriesRes = await withRetry429(() =>
            odooJsonClient.searchRead<{
                id: number;
                name: string;
                complete_name?: string;
            }>("product.category", {
                domain: [],
                fields: ["id", "name", "complete_name"],
                order: "complete_name asc",
                limit: 500,
            })
        ).catch((err) => {
            console.error("Erreur chargement product.category:", err);
            return [];
        });

        await sleep(150);

        const segmentsRes = await withRetry429(() =>
            odooJsonClient.readGroup<{
                x_studio_segment: [number, string] | string | false;
            }>("product.template", {
                domain: [
                    ["hs_code", "!=", false],
                    ["hs_code", "!=", ""],
                    ["active", "=", true],
                    ["type", "=", "consu"],
                    ["x_studio_segment", "!=", false],
                ],
                fields: ["x_studio_segment"],
                groupby: ["x_studio_segment"],
                lazy: true,
            })
        ).catch((err) => {
            console.error("Erreur chargement x_studio_segment:", err);
            return [];
        });

        await sleep(150);

        const brandsRes = await withRetry429(() =>
            odooJsonClient.readGroup<{
                x_studio_many2one_field_21bvh: [number, string] | false;
            }>("product.template", {
                domain: [
                    ["hs_code", "!=", false],
                    ["hs_code", "!=", ""],
                    ["active", "=", true],
                    ["type", "=", "consu"],
                    ["x_studio_many2one_field_21bvh", "!=", false],
                ],
                fields: ["x_studio_many2one_field_21bvh"],
                groupby: ["x_studio_many2one_field_21bvh"],
                lazy: true,
            })
        ).catch((err) => {
            console.error("Erreur chargement marques:", err);
            return [];
        });

        const brandsMap = new Map<number, string>();
        for (const g of brandsRes) {
            const raw = g.x_studio_many2one_field_21bvh;
            if (Array.isArray(raw) && raw[0] > 0 && raw[1]) {
                brandsMap.set(raw[0], String(raw[1]).trim());
            }
        }

        const brands = Array.from(brandsMap.entries())
            .map(([id, label]) => ({ id, label }))
            .sort((a, b) => a.label.localeCompare(b.label));

        const categories = categoriesRes.map((c) => ({
            id: c.id,
            label: (c.complete_name || c.name).replace(/^All\s*\/\s*/i, ""),
        }));

        const segmentsMap = new Map<string, string>();
        for (const g of segmentsRes) {
            const raw = g.x_studio_segment;
            if (!raw) continue;
            if (Array.isArray(raw)) {
                const value = `m2o:${raw[0]}`;
                const label = String(raw[1] ?? "").trim();
                if (label) segmentsMap.set(value, label);
            } else {
                const label = String(raw).trim();
                if (label) segmentsMap.set(`str:${label}`, label);
            }
        }

        const segments = Array.from(segmentsMap.entries())
            .map(([value, label]) => ({ value, label }))
            .sort((a, b) => a.label.localeCompare(b.label));

        const result: CatalogFilterOptions = { shops, categories, segments, brands };
        filterOptionsCache = { value: result, expiresAt: Date.now() + FILTER_TTL_MS };
        return result;
    })();

    filterOptionsInFlight = promise;
    try {
        return await promise;
    } finally {
        filterOptionsInFlight = null;
    }
}

// ─────────────────────────────────────────────────────────────
// Tableau 1 : Catalogue stock > 0 paginé par hs_code
// ─────────────────────────────────────────────────────────────

async function fetchFullStockedCatalog({
    shopId,
    categoryId,
    segment,
    brandId
}: {
    shopId: string;
    categoryId: string;
    segment: string;
    brandId: string;
}): Promise<CachedCatalogRow[]> {
    const { locations } = await getActiveShopLocations();
    const filteredLocations =
        shopId && shopId !== "all"
            ? locations.filter((l) => l.shop_id === shopId)
            : locations;

    const locationIds = filteredLocations.map((l) => l.odoo_location_id);
    if (locationIds.length === 0) return [];

    const quantDomain: OdooDomain = [
        ["location_id", "in", locationIds],
        ["quantity", "!=", 0],
        ["product_id.hs_code", "!=", false],
        ["product_id.hs_code", "!=", ""],
        ["product_id.active", "=", true],
        ["product_id.type", "=", "consu"],
    ];

    if (categoryId && categoryId !== "all") {
        const catNum = Number(categoryId);
        if (Number.isInteger(catNum) && catNum > 0) {
            quantDomain.push(["product_id.categ_id", "child_of", catNum]);
        }
    }

    if (segment && segment !== "all") {
        if (segment.startsWith("m2o:")) {
            const segId = Number(segment.slice(4));
            if (Number.isInteger(segId) && segId > 0) {
                quantDomain.push(["product_id.x_studio_segment", "=", segId]);
            }
        } else if (segment.startsWith("str:")) {
            quantDomain.push(["product_id.x_studio_segment", "=", segment.slice(4)]);
        } else {
            quantDomain.push(["product_id.x_studio_segment", "=", segment]);
        }
    }

    if (brandId && brandId !== "all") {
        const brandNum = Number(brandId);
        if (Number.isInteger(brandNum) && brandNum > 0) {
            quantDomain.push(["product_id.x_studio_many2one_field_21bvh", "=", brandNum]);
        }
    }

    // 1. Somme du stock par product_id sur les emplacements actifs
    const quantGroups = await withRetry429(() =>
        odooJsonClient.readGroup<{
            product_id: [number, string] | false;
            quantity?: number;
        }>("stock.quant", {
            domain: quantDomain,
            fields: ["product_id", "quantity"],
            groupby: ["product_id"],
            limit: 20000,
            lazy: true,
        })
    );

    const stockByProductId = new Map<number, number>();
    for (const g of quantGroups) {
        const pId = Array.isArray(g.product_id) ? g.product_id[0] : 0;
        const qty = Number(g.quantity ?? 0);
        if (pId > 0 && qty !== 0) {
            stockByProductId.set(pId, (stockByProductId.get(pId) ?? 0) + qty);
        }
    }

    const allVariantIds = Array.from(stockByProductId.keys());
    if (allVariantIds.length === 0) return [];

    // 2. Récupérer les variantes séquentiellement (anti-429)
    const CHUNK_SIZE = 1000;
    const variants: OdooProductVariant[] = [];

    for (let i = 0; i < allVariantIds.length; i += CHUNK_SIZE) {
        if (i > 0) await sleep(150);
        const chunk = allVariantIds.slice(i, i + CHUNK_SIZE);
        const batch = await withRetry429(() =>
            odooJsonClient.searchRead<OdooProductVariant>("product.product", {
                domain: [["id", "in", chunk]],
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

    // 3. Regroupement par (hs_code + couleur) et calcul min(create_date) par hs_code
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
            productIds: number[];
        }
    >();

    const totalByHsCode = new Map<string, number>();
    const oldestDateByHsCode = new Map<string, string | null>();

    for (const v of variants) {
        const hsCode = (v.hs_code || "").trim();
        if (!hsCode) continue;

        const qty = stockByProductId.get(v.id) ?? 0;
        totalByHsCode.set(hsCode, (totalByHsCode.get(hsCode) ?? 0) + qty);

        const prevOldest = oldestDateByHsCode.get(hsCode) ?? null;
        oldestDateByHsCode.set(hsCode, pickOldestDate(prevOldest, v.create_date));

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
                productIds: [],
            });
        }

        const g = grouped.get(rowKey)!;
        if (segmentLabel) g.segments.add(segmentLabel);
        if (brand) g.brands.add(brand);
        if (v.name) g.names.add(v.name);
        if (cost > 0) g.costs.push(cost);
        if (price > 0) g.prices.push(price);
        g.totalStock += qty;
        g.productIds.push(v.id);
    }

    // 4. Garder uniquement les hs_code avec stock total > 0
    const rows: CachedCatalogRow[] = [];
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

        const brandStr = Array.from(g.brands).join(", ") || "—";
        const segmentStr = Array.from(g.segments).join(", ") || "";
        const searchBlob = [
            g.hs_code,
            g.color,
            g.category,
            brandStr,
            segmentStr,
            ...Array.from(g.names),
        ]
            .join(" ")
            .toLowerCase();

        rows.push({
            rowKey,
            hs_code: g.hs_code,
            color: g.color,
            category: g.category,
            segment: segmentStr,
            brand: brandStr,
            imageUrl: buildPromoImageUrl(g.hs_code, g.color, segmentStr),
            createDate: oldestDateByHsCode.get(g.hs_code) ?? null,
            cost: Number(avgCost.toFixed(2)),
            currentPrice: Number(avgPrice.toFixed(2)),
            totalStock: Math.round(g.totalStock),
            stockByShop: {},
            variantCount: g.productIds.length,
            productIds: g.productIds,
            searchBlob,
        });
    });

    rows.sort((a, b) =>
        a.hs_code === b.hs_code
            ? a.color.localeCompare(b.color)
            : a.hs_code.localeCompare(b.hs_code)
    );

    return rows;
}

export async function getCatalogPageByHsCode({
    page = 1,
    pageSize = 15,
    search = "",
    shopId = "all",
    categoryId = "all",
    segment = "all",
    brandId = "all",
    forceRefresh = false,
}: {
    page?: number;
    pageSize?: number;
    search?: string;
    shopId?: string;
    categoryId?: string;
    segment?: string;
    brandId?: string;
    forceRefresh?: boolean;
}): Promise<CatalogPageResult> {
    const safePage = Math.max(1, page);
    const safeSize = Math.min(50, Math.max(5, pageSize));
    const cacheKey = `${shopId}::${categoryId}::${segment}::${brandId}`;
    const now = Date.now();

    let allRows: CachedCatalogRow[];

    const cached = catalogCache.get(cacheKey);
    if (!forceRefresh && cached && cached.expiresAt > now) {
        allRows = cached.value;
    } else {
        let inFlight = !forceRefresh ? catalogInFlight.get(cacheKey) : undefined;
        if (!inFlight) {
            inFlight = fetchFullStockedCatalog({ shopId, categoryId, segment, brandId })
                .then((rows) => {
                    catalogCache.set(cacheKey, {
                        value: rows,
                        expiresAt: Date.now() + CATALOG_TTL_MS,
                    });
                    return rows;
                })
                .finally(() => {
                    catalogInFlight.delete(cacheKey);
                });
            catalogInFlight.set(cacheKey, inFlight);
        }
        allRows = await inFlight;
    }

    const q = search.trim().toLowerCase();
    const matchedRows = q
        ? allRows.filter((r) => r.searchBlob.includes(q))
        : allRows;

    const distinctHsCodes: string[] = [];
    const seenHs = new Set<string>();
    for (const r of matchedRows) {
        if (!seenHs.has(r.hs_code)) {
            seenHs.add(r.hs_code);
            distinctHsCodes.push(r.hs_code);
        }
    }

    const totalHsCodes = distinctHsCodes.length;
    const totalPages = Math.ceil(totalHsCodes / safeSize);
    const start = (safePage - 1) * safeSize;
    const pageHsSet = new Set(distinctHsCodes.slice(start, start + safeSize));

    const pageRows: CatalogHsRow[] = matchedRows
        .filter((r) => pageHsSet.has(r.hs_code))
        .map(({ searchBlob: _omit, ...row }) => row);

    return {
        rows: pageRows,
        page: safePage,
        pageSize: safeSize,
        hasNext: safePage < totalPages,
        totalHsCodes,
        totalPages,
    };
}

// ─────────────────────────────────────────────────────────────
// Tableau 2 : Détails Odoo pour les hs_codes mis dans la promo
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

        const prevOldest = oldestDateByHsCode.get(hsCode) ?? null;
        oldestDateByHsCode.set(hsCode, pickOldestDate(prevOldest, v.create_date));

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

        const row: CatalogHsRow = {
            rowKey,
            hs_code: g.hs_code,
            color: g.color,
            category: g.category,
            segment: Array.from(g.segments).join(", ") || "",
            brand: Array.from(g.brands).join(", ") || "—",
            imageUrl: buildPromoImageUrl(g.hs_code, g.color, Array.from(g.segments)[0]),
            createDate: oldestDateByHsCode.get(g.hs_code) ?? null,
            cost: Number(avgCost.toFixed(2)),
            currentPrice: Number(avgPrice.toFixed(2)),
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
// Export Excel : id_externe, barcode, nom, coût, prix *1.25 /1.25, tags + slug
// ─────────────────────────────────────────────────────────────

export async function getExportProductsByHsCodes(
    items: Array<{ hs_code: string; promo_price: number }>,
    promoName: string
): Promise<PromoExportProductRow[]> {
    const priceByHs = new Map<string, number>();
    for (const item of items) {
        if (item.hs_code.trim()) {
            priceByHs.set(item.hs_code.trim(), Number(item.promo_price ?? 0));
        }
    }

    const hsCodes = Array.from(priceByHs.keys());
    if (hsCodes.length === 0) return [];

    const promoSlug = slugifyPromoName(promoName);

    const CHUNK_SIZE = 100;
    const variants: OdooProductVariant[] = [];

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
        };
    });
}