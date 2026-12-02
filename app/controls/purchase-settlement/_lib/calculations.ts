import type { SettlementBatch, SettlementCalculations } from "./types";

export function computeSettlement(batch: SettlementBatch): SettlementCalculations {
    const totalDisbursed = Number(batch.totalDisbursed ?? 0);
    const totalPos = (batch.pos ?? []).reduce(
        (sum, p) => sum + Number(p.invoiceAmount ?? 0),
        0,
    );
    const totalExpenses = (batch.expenses ?? []).reduce(
        (sum, e) => sum + Number(e.amount ?? 0),
        0,
    );
    const totalJustified = Number((totalPos + totalExpenses).toFixed(2));
    const difference = Number((totalDisbursed - totalJustified).toFixed(2));

    return {
        totalDisbursed,
        totalPos,
        totalExpenses,
        totalJustified,
        difference,
        isZero: Math.abs(difference) === 0,
    };
}