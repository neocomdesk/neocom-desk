import { describe, expect, it } from 'vitest';
import { fittingItemCounts } from '@/engine/fittings/fittingExport';
import { fittingToEft } from '@/engine/fittings/fittingExport';
import type { Fitting } from '@/engine/fittings/types';
import { subtractOwned } from './appraisalOwned';
import { parseAppraisalPaste } from './appraisalPaste';
import { buyEstimate, fittingDemand, parseHullCount } from './appraisalFittings';
import { appraisalMultibuyText } from './appraisalMultibuyText';

const names: Record<number, string> = {
  1: 'Caracal',
  2: 'Osprey',
  3: 'Damage Control II',
  4: 'Heavy Missile Launcher II',
  5: 'Scourge Heavy Missile',
  6: 'Hobgoblin II',
  7: 'Templar II',
  8: 'Nanite Repair Paste',
};
const nameFor = (typeId: number) => names[typeId];

const fit = (shipTypeId: number, shared: number): Fitting => ({
  name: 'x',
  shipTypeId,
  modules: Array.from({ length: shared }, (_, slotIndex) => ({
    slot: 'low' as const,
    slotIndex,
    typeId: 3,
    state: 'online' as const,
  })),
  drones: [],
  cargo: [],
});

describe('parseHullCount', () => {
  it.each(['0', '1', '25'])('accepts %s', (text) => {
    expect(parseHullCount(text)).toBe(Number(text));
  });

  it.each(['', ' ', '-1', '1.5', '1e3', 'x', '9007199254740993'])('rejects "%s"', (text) => {
    expect(parseHullCount(text)).toBeNull();
  });
});

describe('fittingDemand', () => {
  it('multiplies by hull count, merges by type and drops zero hulls', () => {
    const demand = fittingDemand([
      { fitting: fit(1, 3), hulls: 2 },
      { fitting: fit(2, 2), hulls: 3 },
      { fitting: fit(1, 8), hulls: 0 },
    ]);
    expect(demand).toEqual(
      new Map([
        [1, 2],
        [3, 12],
        [2, 3],
      ])
    );
  });

  it('refuses an unsafe product or sum', () => {
    expect(fittingDemand([{ fitting: fit(1, 2), hulls: Number.MAX_SAFE_INTEGER }])).toBeNull();
    expect(
      fittingDemand([
        { fitting: fit(1, 1), hulls: Number.MAX_SAFE_INTEGER },
        { fitting: fit(2, 1), hulls: 1 },
      ])
    ).toBeNull();
  });

  it('matches the EFT appraisal of one hull, leaving implants and boosters out', () => {
    const full: Fitting = {
      name: 'Full',
      shipTypeId: 1,
      modules: [
        { slot: 'high', slotIndex: 0, typeId: 4, state: 'active', chargeTypeId: 5 },
        { slot: 'high', slotIndex: 1, typeId: 4, state: 'active', chargeTypeId: 5 },
        { slot: 'low', slotIndex: 0, typeId: 3, state: 'offline' },
      ],
      drones: [{ typeId: 6, quantity: 5, state: 'active' }],
      fighters: [{ typeId: 7, quantity: 9, state: 'active' }],
      cargo: [{ typeId: 8, quantity: 100 }],
      implantSet: { implants: [999], boosters: [998] },
    };
    const demand = fittingDemand([{ fitting: full, hulls: 1 }])!;
    const eft = parseAppraisalPaste(fittingToEft(full, nameFor));
    const list = parseAppraisalPaste(
      appraisalMultibuyText([...demand].map(([id, quantity]) => ({ name: nameFor(id), quantity })))
    );
    const byName = (entries: typeof eft) =>
      Object.fromEntries(entries.map((e) => [e.name, e.quantity]));
    expect(byName(list)).toEqual(byName(eft));
    expect(demand.size).toBeLessThan(fittingItemCounts(full).size);
  });
});

describe('buyEstimate', () => {
  const rows: { typeId: number; quantity: number; sellEach: number | null }[] = [
    { typeId: 3, quantity: 12, sellEach: 100 },
  ];

  it('counts owned stock once', () => {
    expect(buyEstimate(subtractOwned(rows, new Map([[3, 5]])))).toEqual({
      types: 1,
      total: 700,
      unpriced: 0,
    });
    expect(buyEstimate(rows)).toEqual({ types: 1, total: 1200, unpriced: 0 });
    expect(buyEstimate(subtractOwned(rows, new Map([[3, 12]])))).toEqual({
      types: 0,
      total: 0,
      unpriced: 0,
    });
  });

  it('counts missing types with no price apart from the total', () => {
    expect(buyEstimate([...rows, { typeId: 4, quantity: 1, sellEach: null }])).toEqual({
      types: 2,
      total: 1200,
      unpriced: 1,
    });
  });
});
