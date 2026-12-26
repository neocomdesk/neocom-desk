import { describe, expect, it } from 'vitest';
import type { BpcContractRow } from '@/engine/contracts/bpcSearch';
import { cheapestCopyPerRun, cheapestOriginalPrice } from './originalSellers';

function row(overrides: Partial<BpcContractRow>): BpcContractRow {
  return {
    contractId: 1,
    regionId: 10000002,
    locationId: 60003760,
    typeId: 1000,
    me: 0,
    te: 0,
    runs: 10,
    quantity: 1,
    price: 1_000_000,
    isAuction: false,
    isMultiType: false,
    ...overrides,
  } as BpcContractRow;
}

const T1_BY_T2 = new Map([[2000, 1000]]);

describe('cheapestCopyPerRun', () => {
  it('prices a run of the T1 in the hub region, ignoring contracts that also ask PLEX', () => {
    const rows = [row({ contractId: 1 }), row({ contractId: 2, price: 10, requestedPlex: 5 })];
    expect(cheapestCopyPerRun(rows, 2000, 'jita', T1_BY_T2)).toBe(100_000);
    expect(cheapestCopyPerRun(rows, 2000, 'jita', null)).toBeNull();
  });

  it('ignores a copy contract that also asks for items', () => {
    const rows = [row({ contractId: 1 }), row({ contractId: 2, price: 10, requestsItems: true })];
    expect(cheapestCopyPerRun(rows, 2000, 'jita', T1_BY_T2)).toBe(100_000);
  });
});

describe('cheapestOriginalPrice', () => {
  const original = row({ runs: -1, price: 5_000_000 });

  it('says nothing until the market has answered', () => {
    expect(cheapestOriginalPrice(null, [original], 1000, 60003760)).toBeNull();
  });

  it('skips an original that also asks PLEX', () => {
    const plex = row({ contractId: 2, runs: -1, price: 1, requestedPlex: 5 });
    const orders = { sell: [], partial: false };
    expect(cheapestOriginalPrice(orders, [original, plex], 1000, 60003760)).toBe(5_000_000);
  });

  it('skips an original that also asks for items', () => {
    const bait = row({ contractId: 2, runs: -1, price: 1, requestsItems: true });
    const orders = { sell: [], partial: false };
    expect(cheapestOriginalPrice(orders, [original, bait], 1000, 60003760)).toBe(5_000_000);
  });
});
