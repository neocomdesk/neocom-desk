import { describe, expect, it, vi } from 'vitest';
import { createItemSources } from './itemSources';

describe('item sources', () => {
  it('loads again after a failed load, and keeps only a complete one', async () => {
    const loadBuildable = vi
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue(new Map());
    const sources = createItemSources({
      loadCatalogue: async () => [],
      loadShipTree: () => Promise.reject(new Error('never')),
      loadBuildable,
    });
    await sources.load();
    expect(sources.peek()).toBeNull();
    await sources.load();
    expect(loadBuildable).toHaveBeenCalledTimes(2);
  });
});
