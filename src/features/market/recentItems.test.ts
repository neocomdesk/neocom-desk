import { describe, expect, it } from 'vitest';
import { db } from '@/db';
import { addRecentItem, MAX_RECENT_ITEMS, useRecentMarketItems } from './recentItems';

async function hydrateFrom(value: unknown) {
  await db.settings.put({ key: 'marketRecentItems', value });
  useRecentMarketItems.setState({ value: [], hydrated: false });
  await useRecentMarketItems.getState().hydrate();
  return useRecentMarketItems.getState().value;
}

describe('recent market items', () => {
  it('puts the newest first without repeats', () => {
    expect(addRecentItem([1, 2, 3], 3)).toEqual([3, 1, 2]);
  });

  it('keeps at most the limit', () => {
    const full = Array.from({ length: MAX_RECENT_ITEMS }, (_, i) => i + 1);
    expect(addRecentItem(full, 99)).toEqual([99, ...full.slice(0, -1)]);
  });

  it('drops bad stored values', async () => {
    expect(await hydrateFrom('nope')).toEqual([]);
    expect(await hydrateFrom([5, '6', -1, 1.5, null, 5, 7])).toEqual([5, 7]);
    expect(await hydrateFrom([1, 2, 3, 4, 5, 6, 7, 8, 9])).toHaveLength(MAX_RECENT_ITEMS);
  });
});
