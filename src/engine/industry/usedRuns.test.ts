import { describe, expect, it } from 'vitest';
import type { ProductionRunRecord } from '@/db';
import { allocateFromRuns, builtInputOffers, builtLinks, usedByRun } from './usedRuns';

const source = (over: Partial<Parameters<typeof builtInputOffers>[1][number]> = {}) => ({
  runId: 'a',
  typeID: 1,
  available: 10,
  unitCost: 100,
  loggedAt: 1,
  ...over,
});

describe('usedByRun', () => {
  it('totals what later runs took from each run', () => {
    const used = usedByRun([
      { usedRuns: [{ runId: 'a', quantity: 2, cost: 200 }] },
      { usedRuns: [{ runId: 'a', quantity: 3, cost: 300 }] },
      {},
    ]);
    expect(used.get('a')).toEqual({ quantity: 5, cost: 500 });
    expect(used.size).toBe(1);
  });
});

describe('allocateFromRuns', () => {
  it('takes the oldest run first and stops at the need', () => {
    const sources = [
      source({ runId: 'new', loggedAt: 2, unitCost: 200 }),
      source({ available: 4 }),
    ];
    expect(allocateFromRuns(sources, 6)).toEqual([
      { runId: 'a', quantity: 4, cost: 400 },
      { runId: 'new', quantity: 2, cost: 400 },
    ]);
  });
});

describe('builtInputOffers', () => {
  const line = { typeID: 1, quantity: 10, remainingQuantity: 10, lineCost: 1500 };

  it('replaces what the plan charged for those units', () => {
    const [offer] = builtInputOffers([line], [source({ available: 4 })]);
    expect(offer).toMatchObject({ typeID: 1, quantity: 4, cost: 400, replaced: 600 });
  });

  it('replaces nothing for units the plan already counted as owned', () => {
    const owned = { ...line, remainingQuantity: 4, lineCost: 600 };
    const [offer] = builtInputOffers([owned], [source({ available: 8 })]);
    expect(offer).toMatchObject({ quantity: 8, cost: 800, replaced: 300 });
  });

  it('offers nothing for a material with no built units left', () => {
    expect(builtInputOffers([line], [source({ typeID: 2 }), source({ available: 0 })])).toEqual([]);
  });
});

describe('builtLinks', () => {
  const t1 = { id: 't1' } as ProductionRunRecord;
  const t2 = {
    id: 't2',
    usedRuns: [{ runId: 't1', quantity: 2, cost: 200 }],
  } as ProductionRunRecord;

  it('lists where the units of these runs went', () => {
    expect(builtLinks([t1], [t1, t2])).toEqual({
      usedIn: [{ run: t2, quantity: 2, cost: 200 }],
      builtFrom: [],
    });
  });

  it('lists what these runs were built from', () => {
    expect(builtLinks([t2], [t1, t2]).builtFrom).toEqual([{ run: t1, quantity: 2, cost: 200 }]);
  });
});
