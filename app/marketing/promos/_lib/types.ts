export interface PromoResultHsRow {
    hs_code: string;
    imageUrl: string;
    color: string;
    category: string;
    segment: string;
    brand: string;
    variantCount: number;
    oldPrice: number; // x_studio_old_price
    promoPrice: number;
    costUnit: number;
    qtySold: number;
    remainingStock: number;
    sellThroughPct: number;
    revenueTtc: number;
    revenueHt: number;
    totalCost: number;
    marginHt: number;
    ordersCount: number;
    salesByShop: Record<string, number>;
}

export interface PromoResultShopRow {
    shopName: string;
    ordersCount: number;
    qtySold: number;
    revenueTtc: number;
    revenueHt: number;
    sharePct: number;
}

export interface PromoResultSaleLine {
    lineId: number;
    orderName: string;
    dateOrder: string;
    shopName: string;
    productName: string;
    barcode: string;
    hs_code: string;
    qty: number;
    priceUnit: number;
    totalTtc: number;
}

export interface PromoResultsResponse {
    promoId: string;
    promoName: string;
    promoSlug: string;
    trackingSource: "odoo_tag" | "hs_codes_fallback";
    taggedProductsCount: number;
    startDate: string;
    endDate: string | null;
    kpis: {
        totalQtySold: number;
        totalRemainingStock: number;
        sellThroughPct: number;
        totalRevenueTtc: number;
        totalRevenueHt: number;
        totalCost: number;
        totalMarginHt: number;
        marginPct: number;
        soldHsCount: number;
        totalHsCount: number;
        ordersCount: number;
    };
    byHsCode: PromoResultHsRow[];
    byShop: PromoResultShopRow[];
    recentSales: PromoResultSaleLine[];
    fetchedAt: string;
}

export interface OdooProductRow {
    id: number;
    name: string;
    hs_code: string | false;
    barcode: string | false;
    standard_price: number;
    list_price: number;
    lst_price?: number;
    categ_id: [number, string] | false;
    x_studio_segment?: [number, string] | string | false;
    x_studio_many2one_field_Arl5D: [number, string] | false;
    x_studio_many2one_field_21bvh: [number, string] | false;
    x_studio_old_price: number | false;
}

export interface OdooPosOrderLineRow {
    id: number;
    product_id: [number, string] | false;
    order_id: [number, string] | false;
    qty: number;
    price_unit: number;
    price_subtotal: number;
    price_subtotal_incl: number;
    create_date: string;
}

export interface OdooPosOrderRow {
    id: number;
    name: string;
    date_order: string;
    config_id: [number, string] | false;
}

export interface OdooStockQuantRow {
    id: number;
    product_id: [number, string] | false;
    location_id: [number, string] | false;
    quantity: number;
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
    oldPrice: number;
}

export interface ActiveShopLocation {
    odoo_location_id: number;
    shop_id: string;
    shop_name: string;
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

export interface OdooProductVariant {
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
    x_studio_old_price?: number | false;
}

export interface OdooStockQuant {
    id: number;
    product_id: [number, string];
    location_id: [number, string];
    quantity: number;
}

export interface OdooIrModelData {
    res_id: number;
    module: string | false;
    name: string;
}
