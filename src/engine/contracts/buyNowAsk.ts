import type { PublicContractOfferRow } from '@/engine/contracts/contractOffers';
import { buyoutOf, offerUnitPrice } from '@/engine/contracts/contractSearch';

export interface BuyNowAsk {
  each: number;
  perRun?: number;
}

export function lowestBuyNowAsks(
  offers: readonly PublicContractOfferRow[],
  now: number = Date.now()
): Map<number, BuyNowAsk> {
  const lowest = new Map<number, BuyNowAsk>();
  for (const row of offers) {
    if (row.requestsItems || row.dateExpired <= now) continue;
    if (row.isAuction && buyoutOf(row) === null) continue;
    const each = offerUnitPrice(row, null);
    if (each === undefined || !(each > 0)) continue;
    const best = lowest.get(row.typeId);
    const perRun = row.runs !== undefined && row.runs > 0 ? each / row.runs : undefined;
    lowest.set(row.typeId, {
      each: Math.min(each, best?.each ?? each),
      perRun: perRun === undefined ? best?.perRun : Math.min(perRun, best?.perRun ?? perRun),
    });
  }
  return lowest;
}
