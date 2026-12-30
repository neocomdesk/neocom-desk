import { describe, expect, it } from 'vitest';
import type { PublicContractOfferRow } from '@/engine/contracts/contractOffers';
import {
  cheapestSkinContract,
  cheapestSkinSale,
  rankSkinOffers,
  type SkinOffer,
} from './skinOffers';

const NOW = 1_000;

const row = (over: Partial<PublicContractOfferRow> = {}): PublicContractOfferRow => ({
  contractId: 1,
  regionId: 1,
  locationId: 1,
  typeId: 100,
  price: 50,
  isAuction: false,
  quantity: 1,
  lineCount: 1,
  dateExpired: NOW + 1,
  ...over,
});

describe('cheapestSkinSale', () => {
  it('takes the cheapest licence that has a price, with its days', () => {
    const prices = new Map([
      [100, null],
      [101, 30],
      [102, 20],
    ]);
    expect(
      cheapestSkinSale([[100], [101], [102, 30]], (typeId) => prices.get(typeId) ?? null)
    ).toEqual({ typeId: 102, days: 30, isk: 20 });
  });

  it('is null with nothing on sale', () => {
    expect(cheapestSkinSale([[100]], () => null)).toBeNull();
  });
});

describe('cheapestSkinContract', () => {
  it('takes the cheapest contract that sells one licence alone for ISK', () => {
    const rows = [
      row({ price: 90 }),
      row({ price: 70 }),
      row({ price: 1, isAuction: true, buyout: 2 }),
      row({ price: 1, lineCount: 2 }),
      row({ price: 1, lineCount: undefined }),
      row({ price: 1, quantity: 5 }),
      row({ price: 1, requestsItems: true }),
      row({ price: 1, requestedPlex: 10 }),
      row({ price: 0 }),
      row({ price: 1, dateExpired: NOW }),
      row({ price: 1, typeId: 999 }),
    ];
    expect(cheapestSkinContract([[100]], rows, NOW)).toEqual({ typeId: 100, isk: 70 });
  });
});

describe('rankSkinOffers', () => {
  const market: SkinOffer = { kind: 'market', hubId: 'jita', typeId: 1, isk: 50 };
  const contract: SkinOffer = { kind: 'contract', typeId: 1, isk: 40 };
  const lp = (cost: number | null): SkinOffer => ({
    kind: 'lp',
    typeId: 1,
    corporationId: 7,
    corpName: 'CONCORD',
    offerId: 9,
    lp: 10,
    isk: 1,
    turnIns: false,
    cost,
  });

  it('puts the cheapest first, an LP offer by its LP valued in ISK', () => {
    expect(rankSkinOffers([market, contract, lp(45)])).toEqual([contract, lp(45), market]);
  });

  it('never ranks an LP offer it cannot value above an ISK price', () => {
    expect(rankSkinOffers([lp(null), market])).toEqual([market, lp(null)]);
  });
});
