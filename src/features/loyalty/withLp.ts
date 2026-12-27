import { priceRedemptions } from '@/engine/loyalty/redemptions';
import type { LiveBook } from '@/features/market/liveBooks';
import type { LoyaltyOfferRow } from './offerRows';
import { outputUnitsOf } from './offerRowDisplay';
import { redemptionInput, type RedemptionContext } from './redemptionInput';

export const WITH_LP_ROWS = 25;

export interface WithLp {
  redemptions: number;
  profit: number | null;
  daysToSell: number | null;
  noSales: boolean;
  materialsShort: boolean;
  units: number;
  unsold: number;
}

export function redemptionsAffordable(playerLp: number | null, lpCost: number): number {
  return playerLp !== null && lpCost > 0 ? Math.floor(playerLp / lpCost) : 0;
}

export function withLpRows(
  rows: readonly LoyaltyOfferRow[],
  playerLp: number | null
): LoyaltyOfferRow[] {
  return rows
    .filter(
      (row) =>
        row.profit.iskPerLp !== null && redemptionsAffordable(playerLp, row.offer.lp_cost) > 0
    )
    .sort((a, b) => b.profit.iskPerLp! - a.profit.iskPerLp!)
    .slice(0, WITH_LP_ROWS);
}

export function withLpOf(
  row: LoyaltyOfferRow,
  bookOf: (typeId: number) => LiveBook | undefined,
  context: RedemptionContext
): WithLp {
  const redemptions = redemptionsAffordable(context.playerLp, row.offer.lp_cost);
  const { output, profit, requiredLines } = priceRedemptions(
    redemptionInput(row, redemptions, bookOf, context)
  );
  const listed = context.priceBasis === 'sell';
  const units = (outputUnitsOf(row, context.catalog) ?? 0) * redemptions;
  return {
    redemptions,
    profit: profit.profit,
    units,
    unsold: output.unsold,
    daysToSell: listed && row.sellsPerDay ? units / row.sellsPerDay : null,
    noSales: listed && row.sellsPerDay === 0,
    materialsShort: requiredLines.some((line) => line.unfilled > 0),
  };
}
