import { describe, expect, it } from 'vitest';
import type { PiData } from '@/sde/types';
import { drawnPlanetSizes, planetGroups, planetRows } from './planetRows';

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
      { planetId: 100, index: 1, type: 'barren', diameterKm: 6000, resources: [raw[0]] },
      {
        planetId: 101,
        index: 2,
        type: 'gas',
        diameterKm: null,
        resources: raw,
      },
    ]);
  });

  it('leaves out planet types that hold no colony', () => {
    expect(planetRows([100, 30889, 1], {}, pi)).toEqual([]);
  });
});

const threePlanets = planetRows(
  [100, 2016, 1, 101, 13, 2, 102, 13, 3],
  { '100': 1000, '101': 16000 },
  pi
);

describe('planetGroups', () => {
  it('puts planets of one type together, the commonest type first', () => {
    expect(planetGroups(threePlanets).map((g) => [g.type, g.planets.map((p) => p.index)])).toEqual([
      ['gas', [2, 3]],
      ['barren', [1]],
    ]);
  });
});

describe('drawnPlanetSizes', () => {
  it('draws the largest planet at full size, smaller ones smaller, and an unknown one small', () => {
    expect([...drawnPlanetSizes(threePlanets).values()]).toEqual([13, 52, 20]);
  });
});
