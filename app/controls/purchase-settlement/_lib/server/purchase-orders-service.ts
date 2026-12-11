import { odooClient, OdooDomain } from "@/lib/odoo/odoo-json2-client";

const PO_PREFIXES = ["P.FEM", "P.BTY", "P.KID"] as const;

export interface SettlementPoOption {
    id: number;
    name: string;
    partnerId: number;
    partnerName: string;
    amountTotal: number;
    partnerRef: string | null;
    state: string;
}

export interface SettlementSupplier {
    id: number;
    name: string;
}

export async function fetchSettlementPurchaseOrders(): Promise<SettlementPoOption[]> {
    try {
        const domain: OdooDomain = [
            ["state", "in", ["purchase", "done"]],
            "|", "|",
            ["partner_id.name", "ilike", "P.FEM%"],
            ["partner_id.name", "ilike", "P.BTY%"],
            ["partner_id.name", "ilike", "P.KID%"],
        ];

        const pos = await odooClient.searchRead<{
            id: number;
            name: string;
            partner_id: [number, string] | false;
            amount_total: number;
            partner_ref: string | false;
            state: string;
        }>("purchase.order", {
            domain,
            fields: ["name", "partner_id", "amount_total", "partner_ref", "state"],
            limit: 500,
            order: "id desc",
        });

        return pos
            .filter((po) => Array.isArray(po.partner_id))
            .map((po) => ({
                id: po.id,
                name: po.name,
                partnerId: (po.partner_id as [number, string])[0],
                partnerName: (po.partner_id as [number, string])[1],
                amountTotal: Number(po.amount_total ?? 0),
                partnerRef: po.partner_ref || null,
                state: po.state,
            }));
    } catch (e) {
        console.error("[SETTLEMENT_PO] fetch failed:", e);
        return [];
    }
}

export function extractSuppliers(pos: SettlementPoOption[]): SettlementSupplier[] {
    const map = new Map<number, string>();
    for (const po of pos) {
        if (!map.has(po.partnerId)) map.set(po.partnerId, po.partnerName);
    }
    return Array.from(map.entries())
        .map(([id, name]) => ({ id, name }))
        .sort((a, b) => a.name.localeCompare(b.name, "fr"));
}