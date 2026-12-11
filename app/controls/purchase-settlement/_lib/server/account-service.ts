import { odooClient } from "@/lib/odoo/odoo-json2-client";

export const TRACKED_ACCOUNT_CODES = [
    // "571005",
    "571006",
    // "571008",
    "571009",
    "520002",
    "520006",
    "520015",
] as const;

export interface TrackedAccount {
    id: number;
    code: string;
    name: string;
    balance: number;
}

/**
 * Récupère les comptes Odoo suivis avec leur solde courant.
 * - Odoo 17+ expose `current_balance` sur account.account (balance debit - credit, toutes écritures comptabilisées).
 * - On préserve l'ordre défini dans TRACKED_ACCOUNT_CODES.
 */
export async function fetchTrackedAccounts(): Promise<TrackedAccount[]> {
    const accounts = await odooClient.searchRead<{
        id: number;
        code: string;
        name: string;
        current_balance: number;
    }>("account.account", {
        domain: [["code", "in", [...TRACKED_ACCOUNT_CODES]]],
        fields: ["code", "name", "current_balance"],
        limit: 50,
    });

    const byCode = new Map(accounts.map((a) => [a.code, a]));

    return TRACKED_ACCOUNT_CODES.flatMap((code) => {
        const acc = byCode.get(code);
        if (!acc) return [];
        return [
            {
                id: acc.id,
                code: acc.code,
                name: acc.name,
                balance: Number(acc.current_balance ?? 0),
            },
        ];
    });
}