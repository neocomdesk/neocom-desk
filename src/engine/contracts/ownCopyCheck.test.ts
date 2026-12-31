import { describe, expect, it } from 'vitest';
import type { BpcContractRow } from './bpcSearch';
import { ownCopyCheck } from './ownCopyCheck';

const OWN = 1;
const TYPE = 24703;
const NOW = 1_000;

function row(overrides: Partial<BpcContractRow>): BpcContractRow {
  return {
    contractId: OWN,
    regionId: 10000002,
    locationId: 60003760,
    typeId: TYPE,
    price: 1_000_000,
    isAuction: false,
    me: 10,
    te: 20,
    runs: 1,
    quantity: 1,
    dateExpired: NOW + 1,
    isMultiType: false,
    ...overrides,
  };
}

const check = (offers: BpcContractRow[]) =>
  ownCopyCheck({ contractId: OWN, typeId: TYPE, offers, now: NOW });

const unresearched = [
  row({ contractId: 2, me: 0, te: 0, price: 2_000_000 }),
  row({ contractId: 3, me: 2, te: 4, price: 6_000_000, runs: 2 }),
  row({ contractId: 4, me: 0, te: 0, price: 8_000_000 }),
];

describe('ownCopyCheck', () => {
  it('holds a listed contract against similar copies, by its listed ME, TE and runs', () => {
    const similar = [2, 3, 4].map((contractId) => row({ contractId, price: contractId * 1e6 }));
    expect(check([row({}), ...similar, ...unresearched])).toMatchObject({
      kind: 'similar',
      perRun: 1_000_000,
      medianPerRun: 3_000_000,
      cheapestPerRun: 2_000_000,
      count: 3,
    });
  });

  it('falls back to copies at any ME and TE for a contract that is not listed', () => {
    expect(check(unresearched)).toEqual({
      kind: 'any',
      perRun: null,
      medianPerRun: 3_000_000,
      cheapestPerRun: 2_000_000,
      count: 3,
    });
  });

  it('keeps the per-run ask of a listed contract with too few similar copies', () => {
    expect(check([row({ runs: 4 }), ...unresearched])).toMatchObject({
      kind: 'any',
      perRun: 250_000,
      count: 3,
    });
  });

  it('never counts the contract itself, another blueprint, an auction or a bundle', () => {
    expect(
      check([
        row({}),
        row({ contractId: 2 }),
        row({ contractId: 3 }),
        row({ contractId: 4, typeId: 7 }),
        row({ contractId: 5, me: 0, isAuction: true }),
        row({ contractId: 6, me: 0, isMultiType: true }),
      ])
    ).toBeNull();
  });

  it('leaves out copies whose listing has expired', () => {
    const [first, ...rest] = unresearched;
    expect(check([{ ...first!, dateExpired: NOW }, ...rest])).toBeNull();
  });

  it('claims no ME or TE, only the per-run ask, for several lines of the blueprint', () => {
    expect(check([row({}), row({ me: 0 }), ...unresearched])).toMatchObject({
      kind: 'any',
      perRun: 500_000,
    });
  });
});
