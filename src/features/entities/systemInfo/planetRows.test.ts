import { describe, expect, it } from 'vitest';
import type { PiData } from '@/sde/types';
import { planetRows } from './planetRows';

const raw = [
  {
    typeID: 1,
    name: 'Base Metals',
    volume: 0.01,
    planetTypes: ['barren' as const, 'gas' as const],
  },
  { typeID: 2, name: 'Noble Gas', volume: 0.01, planetTypes: ['gas' as const] },
];

const pi = {
  raw,
  planetTypeByTypeId: { '13': 'gas', '2016': 'barren' },
} as unknown as PiData;

describe('planetRows', () => {
  it('makes one row per planet in orbit order, with diameter and raw resources', () => {
    expect(planetRows([101, 13, 2, 100, 2016, 1], { '100': 3000 }, pi)).toEqual([
      { planetId: 100, index: 1, type: 'barren', diameterKm: 6000, resources: ['Base Metals'] },
      {
        planetId: 101,
        index: 2,
        type: 'gas',
        diameterKm: null,
        resources: ['Base Metals', 'Noble Gas'],
      },
    ]);
  });

  it('leaves out planet types that hold no colony', () => {
    expect(planetRows([100, 30889, 1], {}, pi)).toEqual([]);
  });
});
