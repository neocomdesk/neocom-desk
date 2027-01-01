import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db';
import { utcDay } from '@/engine/localDay';
import { DAY_MS, MINUTE_MS } from '@/lib/age';
import { DEFAULT_TRADE_HUB } from '@/market/hubs';
import { loadPriceZoneItems } from './priceZonesData';

const mocks = vi.hoisted(() => ({
  assets: vi.fn(),
  history: vi.fn(),
  prices: vi.fn(),
}));

vi.mock('@/features/assets/assets', () => ({ loadCharacterAssets: mocks.assets }));
vi.mock('./priceHistory', () => ({ loadPriceHistory: mocks.history }));
vi.mock('@/market/prices', () => ({ getHubPrices: mocks.prices }));
vi.mock('@/sde/loadMarketSde', () => ({
  loadMarketTypes: async () =>
    Array.from({ length: 200 }, (_, i) => ({ typeId: i + 1, name: `Item ${i + 1}` })),
  loadMarketRegions: async () => [],
}));

const NOW = Date.UTC(2026, 0, 100, 12);

const points = Array.from({ length: 40 }, (_, i) => ({
  date: utcDay(NOW - (40 - i) * DAY_MS),
  average: i === 39 ? 70 : 100,
}));

const asset = (typeId: number, over: object = {}) => ({
  item_id: 1000 + typeId,
  type_id: typeId,
  quantity: 5,
  location_id: 60003760,
  location_type: 'station',
  location_flag: 'Hangar',
  is_singleton: false,
  ...over,
});

const pin = (...typeIds: number[]) =>
  db.quickbars.put({
    id: '1',
    characterId: 1,
    items: typeIds.map((typeId) => ({ typeId, name: `Item ${typeId}` })),
    updatedAt: 0,
  });

const holds = (assets: object[]) => mocks.assets.mockResolvedValue({ cached: { data: assets } });

const load = () => loadPriceZoneItems(1, DEFAULT_TRADE_HUB, NOW);

describe('loadPriceZoneItems', () => {
  beforeEach(async () => {
    await db.quickbars.clear();
    mocks.history.mockReset().mockResolvedValue({ points });
    mocks.prices.mockReset().mockResolvedValue(new Map());
    holds([]);
  });

  it('leaves assembled items and blueprint copies out of what can be sold', async () => {
    holds([asset(1), asset(2, { is_singleton: true }), asset(3, { is_blueprint_copy: true })]);
    const result = await load();
    expect(result.items).toMatchObject([
      { typeId: 1, held: 5, pinned: false, reading: { state: 'low' } },
    ]);
  });

  it('caps history reads at 100, keeping the Quickbar and the most valuable holdings', async () => {
    await pin(200);
    holds(Array.from({ length: 150 }, (_, i) => asset(i + 1)));
    mocks.prices.mockResolvedValue(new Map([[150, { sellMin: 1_000 }]]));
    const result = await load();
    expect(mocks.history).toHaveBeenCalledTimes(100);
    expect(result).toMatchObject({ checked: 100, total: 151 });
    expect(result.items.map((item) => item.typeId)).toEqual(expect.arrayContaining([200, 150]));
  });

  it('reads history cached for a day', async () => {
    await pin(1);
    await load();
    expect(mocks.history).toHaveBeenCalledWith(DEFAULT_TRADE_HUB.regionId, 1, {
      staleAfterMs: DAY_MS - MINUTE_MS,
    });
  });

  it('still lists the Quickbar when assets cannot be read', async () => {
    await pin(1);
    mocks.assets.mockRejectedValue(new Error('no scope'));
    const result = await load();
    expect(result.assetsRead).toBe(false);
    expect(result.items).toHaveLength(1);
  });

  it('counts the reads that failed and dates the oldest one', async () => {
    await pin(1, 2);
    mocks.history
      .mockResolvedValueOnce({ points, fetchedAt: 5 })
      .mockRejectedValueOnce(new Error('down'));
    expect(await load()).toMatchObject({ unread: 1, fetchedAt: 5 });
  });

  it('fails when no history could be read at all', async () => {
    await pin(1, 2);
    mocks.history.mockRejectedValue(new Error('down'));
    await expect(load()).rejects.toThrow('Price history unavailable');
  });
});
