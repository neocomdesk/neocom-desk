import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '@/db';
import {
  ASSET_SORT_SETTING_KEY,
  DEFAULT_ASSET_SORT,
  nextAssetSort,
  resolveAssetSort,
  useAssetSort,
} from './assetSortPreference';

beforeEach(async () => {
  await db.settings.clear();
  useAssetSort.setState({ value: DEFAULT_ASSET_SORT, hydrated: false });
});

describe('useAssetSort', () => {
  it('starts with no pick, unhydrated', () => {
    expect(useAssetSort.getState().value).toBe('auto');
    expect(useAssetSort.getState().hydrated).toBe(false);
  });

  it('persists a choice to Dexie under the assetsItemSort key', async () => {
    await useAssetSort.getState().setValue({ columnId: 'quantity', direction: 'desc' });
    expect((await db.settings.get(ASSET_SORT_SETTING_KEY))?.value).toEqual({
      columnId: 'quantity',
      direction: 'desc',
    });
  });

  it.each([
    [
      { columnId: 'jumps', direction: 'desc' },
      { columnId: 'jumps', direction: 'desc' },
    ],
    ['value', { columnId: 'value', direction: 'desc' }],
    ['quantity', { columnId: 'quantity', direction: 'desc' }],
    ['name', DEFAULT_ASSET_SORT],
    ['nonsense', DEFAULT_ASSET_SORT],
    [{ columnId: 'nonsense', direction: 'asc' }, DEFAULT_ASSET_SORT],
    [{ columnId: 'value', direction: 'sideways' }, DEFAULT_ASSET_SORT],
    [null, DEFAULT_ASSET_SORT],
  ])('reads a stored %j', async (stored, expected) => {
    await db.settings.put({ key: ASSET_SORT_SETTING_KEY, value: stored });
    await useAssetSort.getState().hydrate();
    expect(useAssetSort.getState().value).toEqual(expected);
  });
});

describe('resolveAssetSort', () => {
  it('puts the nearest first for a search and reads All items by name', () => {
    expect(resolveAssetSort('auto', true)).toEqual({ columnId: 'jumps', direction: 'asc' });
    expect(resolveAssetSort('auto', false)).toEqual({ columnId: 'name', direction: 'asc' });
  });

  it('keeps an explicit pick in both', () => {
    const pick = { columnId: 'value', direction: 'desc' } as const;
    expect(resolveAssetSort(pick, true)).toBe(pick);
    expect(resolveAssetSort(pick, false)).toBe(pick);
  });

  it('goes back to the default while the picked column is not on screen', () => {
    const pick = { columnId: 'volume', direction: 'desc' } as const;
    expect(resolveAssetSort(pick, true, ['volume'])).toEqual({
      columnId: 'jumps',
      direction: 'asc',
    });
  });
});

describe('nextAssetSort', () => {
  it('starts names and jumps low to high, figures high to low, then flips', () => {
    const start = { columnId: 'name', direction: 'asc' } as const;
    expect(nextAssetSort(start, 'jumps')).toEqual({ columnId: 'jumps', direction: 'asc' });
    expect(nextAssetSort(start, 'value')).toEqual({ columnId: 'value', direction: 'desc' });
    expect(nextAssetSort(start, 'name')).toEqual({ columnId: 'name', direction: 'desc' });
  });
});
