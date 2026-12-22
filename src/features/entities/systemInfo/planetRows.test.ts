import { describe, expect, it } from 'vitest';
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

describe('planetRows', () => {
  it('makes one row per planet in orbit order, with diameter and raw resources', () => {
    expect(planetRows([101, 13, 2, 100, 2016, 1], { '100': 3000 }, raw)).toEqual([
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
    expect(planetRows([100, 30889, 1], {}, raw)).toEqual([]);
  });
});
