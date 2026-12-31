import { describe, expect, it, vi } from 'vitest';
import { SHIP_TREE } from '@/features/fittings/shipTree/__fixtures__/shipTreeFixture';
import { createItemsProvider, type ItemsProviderOptions } from './itemsProvider';
import { createItemSources } from './itemSources';
import { createMarketItemCatalogue, type MarketItemCatalogue } from './marketItems';
import type { PaletteResult } from './types';

const TENGU = 29984;
const signal = new AbortController().signal;

const stocked = () =>
  createMarketItemCatalogue(async () => [
    { typeId: TENGU, name: 'Tengu', marketGroupId: 1, volume: 1 },
    { typeId: 34, name: 'Tritanium', marketGroupId: 2, volume: 1 },
  ]);

type Overrides = Partial<ItemsProviderOptions> & { catalogue?: MarketItemCatalogue };

function provider({ catalogue, ...overrides }: Overrides = {}) {
  const run = vi.fn();
  const items = createItemsProvider({
    sources: createItemSources({
      loadCatalogue: () => (catalogue ?? stocked()).load(),
      loadShipTree: async () => SHIP_TREE,
      loadBuildable: async () => new Map([[TENGU, { blueprintTypeID: 900 }]]),
    }),
    assets: [{ typeId: TENGU, name: 'Tengu', quantity: 3, holders: [] }],
    corpStock: [{ typeId: TENGU, name: 'Tengu', quantity: 40 }],
    plannedBlueprintIds: new Set(),
    settings: { ship: 'auto', item: 'auto' },
    pageAction: null,
    actionLabel: (id, planned) => (planned && id === 'build' ? 'openPlan' : id),
    ownedText: (quantity) => `own ${quantity}`,
    corpText: (quantity) => `corp ${quantity}`,
    run,
    ...overrides,
  });
  return { items, run };
}

async function rows(options: Overrides = {}, query = 'tengu') {
  const { items, run } = provider(options);
  const results: readonly PaletteResult[] = await items.search(query, signal);
  return { results, run };
}

const actionIds = (result: PaletteResult) => [
  result.primary!.id,
  ...result.actions!.map((action) => action.id),
];

describe('items provider', () => {
  it('lists a hull once, with every way to open it and what is owned', async () => {
    const { results, run } = await rows();
    expect(results).toHaveLength(1);
    expect(actionIds(results[0]!)).toEqual([
      'fit',
      'info',
      'market',
      'assets',
      'corpAssets',
      'build',
    ]);
    expect(results[0]!.sublabel).toContain('own 3 · corp 40');
    results[0]!.run();
    expect(run).toHaveBeenCalledWith('fit', { typeId: TENGU, name: 'Tengu' });
  });

  it('opens the page action on Enter, and the setting over the page', async () => {
    const onPage = await rows({ pageAction: 'corpAssets' });
    expect(actionIds(onPage.results[0]!)[0]).toBe('corpAssets');
    const chosen = await rows({
      pageAction: 'corpAssets',
      settings: { ship: 'market', item: 'auto' },
    });
    expect(actionIds(chosen.results[0]!)[0]).toBe('market');
  });

  it('offers only what applies', async () => {
    const { results } = await rows({ assets: [], corpStock: [] }, 'tritanium');
    expect(actionIds(results[0]!)).toEqual(['info', 'market']);
  });

  it('says when a Build Plan already exists', async () => {
    const { results } = await rows({ plannedBlueprintIds: new Set([900]) });
    expect(results[0]!.actions!.at(-1)!.label).toBe('openPlan');
  });

  it('answers at once when the data is already loaded', async () => {
    const { items } = provider();
    await items.search('tengu', signal);
    expect(Array.isArray(items.search('trit', signal))).toBe(true);
  });

  it('searches market-only items from three characters', async () => {
    expect((await rows({ assets: [], corpStock: [] }, 'tr')).results).toEqual([]);
    expect((await rows({ assets: [], corpStock: [] }, 'tri')).results).toHaveLength(1);
  });

  it('still lists owned items when the catalogue fails, and fails only with nothing to show', async () => {
    const failing = () => createMarketItemCatalogue(() => Promise.reject(new Error('offline')));
    expect((await rows({ catalogue: failing() })).results).toHaveLength(1);
    await expect(rows({ catalogue: failing() }, 'tritanium')).rejects.toThrow('offline');
  });
});
