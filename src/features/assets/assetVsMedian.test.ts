import { describe, expect, it } from 'vitest';
import type { CharacterAsset } from '@/esi/endpoints';
import { vsMedianOf, vsMedianTypeIds } from './assetVsMedian';

const asset = (type_id: number, more: Partial<CharacterAsset> = {}): CharacterAsset => ({
  item_id: type_id,
  type_id,
  quantity: 1,
  location_id: 60003760,
  location_type: 'station',
  location_flag: 'Hangar',
  is_singleton: false,
  ...more,
});

describe('vs 90d in Assets', () => {
  it('reads the most valuable stacks first and leaves out what cannot be sold as listed', () => {
    expect(
      vsMedianTypeIds([
        { asset: asset(1), value: 10 },
        { asset: asset(2), value: 90 },
        { asset: asset(3, { is_singleton: true }), value: 100 },
        { asset: asset(4, { is_blueprint_copy: true }), value: 100 },
      ])
    ).toEqual([2, 1]);
  });

  it('ranks a type by what all its stacks are worth together', () => {
    expect(
      vsMedianTypeIds([
        { asset: asset(1), value: 60 },
        { asset: asset(2), value: 90 },
        { asset: asset(1, { item_id: 5 }), value: 60 },
      ])
    ).toEqual([1, 2]);
  });

  it('gives an assembled item no figure even when its type has one', () => {
    const byType = new Map([[34, 25]]);
    expect(vsMedianOf(asset(34), byType)).toBe(25);
    expect(vsMedianOf(asset(34, { is_singleton: true }), byType)).toBeUndefined();
  });
});
