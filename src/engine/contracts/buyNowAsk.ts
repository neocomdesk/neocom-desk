import type { PublicContractOfferRow } from '@/engine/contracts/contractOffers';
import { buyoutOf, offerUnitPrice } from '@/engine/contracts/contractSearch';

export function lowestBuyNowAsks(
  offers: readonly PublicContractOfferRow[],
  now: number = Date.now(),
  per: 'copy' | 'run' = 'copy'
): Map<number, number> {
  const lowest = new Map<number, number>();
  for (const row of offers) {
    if (row.requestsItems || row.dateExpired <= now) continue;
    if (row.isAuction && buyoutOf(row) === null) continue;
    const each = offerUnitPrice(row, null);
    const runs = per === 'run' ? (row.runs ?? 0) : 1;
    const ask = each === undefined || runs <= 0 ? undefined : each / runs;
    if (ask === undefined || !(ask > 0)) continue;
    const best = lowest.get(row.typeId);
    if (best === undefined || ask < best) lowest.set(row.typeId, ask);
  }
  return lowest;
}
