import { describe, expect, it } from 'vitest';
import { committedSupply } from './committedSupply';

const WATER = 3645;

const systemOf = new Map([
  [1, 10],
  [2, 10],
  [3, 20],
]);

describe('committedSupply', () => {
  it('takes what another colony already imports off the maker’s surplus', () => {
    const { left, transfers } = committedSupply({
      exportablePerHour: new Map([[2, new Map([[WATER, 80]])]]),
      drawPerHour: new Map([[1, new Map([[WATER, 40]])]]),
      systemOf,
    });
    expect(left.get(2)?.get(WATER)).toBe(40);
    expect(transfers).toEqual([{ from: 2, to: 1, typeId: WATER, unitsPerHour: 40 }]);
  });

  it('draws from the same system before a larger maker elsewhere, then spills over', () => {
    const { transfers } = committedSupply({
      exportablePerHour: new Map([
        [2, new Map([[WATER, 30]])],
        [3, new Map([[WATER, 900]])],
      ]),
      drawPerHour: new Map([[1, new Map([[WATER, 40]])]]),
      systemOf,
    });
    expect(transfers).toEqual([
      { from: 2, to: 1, typeId: WATER, unitsPerHour: 30 },
      { from: 3, to: 1, typeId: WATER, unitsPerHour: 10 },
    ]);
  });

  it('leaves the inputs alone and never goes below zero', () => {
    const own = new Map([[2, new Map([[WATER, 10]])]]);
    const { left } = committedSupply({
      exportablePerHour: own,
      drawPerHour: new Map([[1, new Map([[WATER, 40]])]]),
      systemOf,
    });
    expect(left.get(2)?.has(WATER)).toBe(false);
    expect(own.get(2)?.get(WATER)).toBe(10);
  });
});
