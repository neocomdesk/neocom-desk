import { describe, expect, it } from 'vitest';
import type { CharacterAsset } from '@/esi/endpoints';
import { buildAssetTree } from '@/engine/assetTree';
import { mergeCharacterAssets, ownerNamesByStation } from './mergeCharacterAssets';

const asset = (itemId: number, quantity = 1): CharacterAsset => ({
  item_id: itemId,
  type_id: 34,
  quantity,
  location_id: 60003760,
  location_type: 'station',
  location_flag: 'Hangar',
  is_singleton: false,
});

describe('mergeCharacterAssets', () => {
  it('returns the same own list when no other Character is picked', () => {
    const own = [asset(1)];
    const merged = mergeCharacterAssets(own, []);
    expect(merged.assets).toBe(own);
    expect(merged.ownerByItemId.size).toBe(0);
  });

  it('adds every other Character’s rows and says whose they are', () => {
    const merged = mergeCharacterAssets(
      [asset(1)],
      [
        { characterId: 92, assets: [asset(2)] },
        { characterId: 93, assets: [asset(3)] },
      ]
    );
    expect(merged.assets.map((a) => a.item_id)).toEqual([1, 2, 3]);
    expect([...merged.ownerByItemId]).toEqual([
      [2, 92],
      [3, 93],
    ]);
  });

  it('counts an item once when it moved between Characters and both reads still hold it', () => {
    const merged = mergeCharacterAssets(
      [asset(1, 5)],
      [
        { characterId: 92, assets: [asset(1, 7), asset(2)] },
        { characterId: 93, assets: [asset(2)] },
      ]
    );
    expect(merged.assets.map((a) => [a.item_id, a.quantity])).toEqual([
      [1, 5],
      [2, 1],
    ]);
    expect([...merged.ownerByItemId]).toEqual([[2, 92]]);
  });
});

describe('ownerNamesByStation', () => {
  const names = new Map([
    [91, 'Pilot One'],
    [92, 'Pilot Two'],
  ]);
  const at = (itemId: number, locationId: number) => ({
    ...asset(itemId),
    location_id: locationId,
  });

  it('names every holder of a shared place, the lone other holder, and leaves the active one out', () => {
    const { assets, ownerByItemId } = mergeCharacterAssets(
      [at(1, 10), at(2, 20)],
      [{ characterId: 92, assets: [at(3, 10), at(4, 30)] }]
    );
    const owners = ownerNamesByStation(buildAssetTree(assets), ownerByItemId, 91, names);
    expect([...owners]).toEqual([
      [10, ['Pilot One', 'Pilot Two']],
      [30, ['Pilot Two']],
    ]);
  });
});
