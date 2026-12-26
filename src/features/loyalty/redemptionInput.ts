import type { SkillLevels } from '@/engine/industry/types';
import type { RedemptionsInput } from '@/engine/loyalty/redemptions';
import type { ReachableBuyOrder } from '@/engine/market/buyReach';
import { liveHubOrders, reachableBuyOrders } from '@/engine/market/liveBook';
import type { HubOrder } from '@/engine/market/haulingMarket';
import type { ResolvedStandings } from '@/engine/market/standings';
import type { BlueprintCatalog } from '@/features/industry/blueprintCatalog';
import type { LiveBook } from '@/features/market/liveBooks';
import type { TradeHub } from '@/market/hubs';
import type { LoyaltyOfferRow } from './offerRows';
import { buildCostOf, outputUnitsOf, resolveLoyaltyRowItem } from './offerRowDisplay';
import type { PriceBasis } from './priceBasis';

export interface RedemptionContext {
  catalog: BlueprintCatalog | null;
  hub: TradeHub;
  priceBasis: PriceBasis;
  skills: SkillLevels;
  standing: ResolvedStandings | undefined;
  playerLp: number | null;
  jumps: Parameters<typeof reachableBuyOrders>[2];
}

export function redemptionBookTypeIds(row: LoyaltyOfferRow, priceBasis: PriceBasis): number[] {
  const output = resolveLoyaltyRowItem(row).typeId;
  return [
    ...row.requiredItems.map((item) => item.typeId),
    ...(priceBasis === 'buy' && output !== null ? [output] : []),
  ];
}

export function redemptionInput(
  row: LoyaltyOfferRow,
  redemptions: number,
  bookOf: (typeId: number) => LiveBook | undefined,
  { catalog, hub, priceBasis, skills, standing, playerLp, jumps }: RedemptionContext
): RedemptionsInput {
  const instant = priceBasis === 'buy';
  const sellBooks = new Map<number, readonly HubOrder[]>();
  for (const { typeId } of row.requiredItems) {
    const book = bookOf(typeId);
    if (book) sellBooks.set(typeId, liveHubOrders(book.orders));
  }
  const outputTypeId = resolveLoyaltyRowItem(row).typeId;
  const outputBook = instant && outputTypeId !== null ? bookOf(outputTypeId) : undefined;
  let buyOrders: ReachableBuyOrder[] | undefined;
  if (outputBook) {
    const station = { locationId: hub.stationId, systemId: hub.systemId };
    buyOrders = reachableBuyOrders(outputBook.orders, station, jumps);
  }
  const outputUnits = outputUnitsOf(row, catalog);
  return {
    redemptions,
    iskCost: row.offer.isk_cost,
    lpCost: row.offer.lp_cost,
    requiredItems: row.requiredItems,
    outputUnits,
    outputTopUnitPrice:
      row.profit.revenue === null || !outputUnits ? null : row.profit.revenue / outputUnits,
    buildCost: buildCostOf(row),
    stationId: hub.stationId,
    sellBooks,
    outputBasis: instant ? 'instant' : 'order',
    buyOrders,
    outputPriceCeiling: row.revenueCheck?.ceiling ?? null,
    liquidationBasis: instant ? 'instant' : 'order',
    skills,
    standing,
    playerLp,
  };
}
