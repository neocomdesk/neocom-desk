import { describe, expect, it } from 'vitest';
import { colonySystemsByPlanets } from './sellRoute';
import { finderOriginSystem } from './usePlanetFinder';

const systems = colonySystemsByPlanets([30, 20, 30, 10, 20, 30]);

describe('planet finder origin', () => {
  it('lists colony systems by how many planets they hold, lowest id first on a tie', () => {
    expect(systems).toEqual([
      { systemId: 30, planets: 3 },
      { systemId: 20, planets: 2 },
      { systemId: 10, planets: 1 },
    ]);
    expect(colonySystemsByPlanets([9, 4]).map((row) => row.systemId)).toEqual([4, 9]);
  });

  it('starts from the system with the most planets, else where the pilot is', () => {
    expect(finderOriginSystem(null, systems, 99)).toBe(30);
    expect(finderOriginSystem(null, [], 99)).toBe(99);
    expect(finderOriginSystem(null, [], null)).toBeNull();
  });

  it('follows the current system or a picked one', () => {
    expect(finderOriginSystem('current', systems, 99)).toBe(99);
    expect(finderOriginSystem('current', systems, null)).toBe(30);
    expect(finderOriginSystem(12345, systems, 99)).toBe(12345);
  });
});
