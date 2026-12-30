import type { PublicContractOfferRow } from '@/engine/contracts/contractOffers';

export type SkinLicence = readonly [typeId: number, days?: number];

export interface SkinSale {
  typeId: number;
  days?: number;
  isk: number;
}

export type SkinOffer = SkinSale &
  (
    | { kind: 'market'; hubId: string }
    | { kind: 'contract' }
    | {
        kind: 'lp';
        corporationId: number;
        corpName: string;
        offerId: number;
        lp: number;
        turnIns: boolean;
        cost: number | null;
      }
  );

export function cheapestSkinSale(
  licences: readonly SkinLicence[],
  priceOf: (typeId: number) => number | null
): SkinSale | null {
  let best: SkinSale | null = null;
  for (const [typeId, days] of licences) {
    const isk = priceOf(typeId);
    if (isk !== null && (best === null || isk < best.isk))
      best = { typeId, isk, ...(days !== undefined && { days }) };
  }
  return best;
}

export function cheapestSkinContract(
  licences: readonly SkinLicence[],
  rows: readonly PublicContractOfferRow[],
  now: number
): SkinSale | null {
  const prices = new Map<number, number>();
  for (const row of rows) {
    if (row.isAuction || row.requestsItems || row.requestedPlex) continue;
    if (row.lineCount !== 1 || row.quantity !== 1) continue;
    if (row.dateExpired <= now || !(row.price > 0)) continue;
    prices.set(row.typeId, Math.min(row.price, prices.get(row.typeId) ?? Infinity));
  }
  return cheapestSkinSale(licences, (typeId) => prices.get(typeId) ?? null);
}

function iskCost(offer: SkinOffer): number {
  return (offer.kind === 'lp' ? offer.cost : offer.isk) ?? Infinity;
}

export function rankSkinOffers(offers: readonly SkinOffer[]): SkinOffer[] {
  return [...offers].sort((a, b) => {
    const [costA, costB] = [iskCost(a), iskCost(b)];
    return costA === costB ? 0 : costA - costB;
  });
}
