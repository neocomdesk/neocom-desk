// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { DEFAULT_TRADE_HUB } from '@/market/hubs';
import { useAppraisalBlueprints } from './useAppraisalBlueprints';

vi.mock('@/sde/loadSde', () => ({
  loadBlueprints: async () => ({
    100: {
      activity: 'manufacturing',
      products: [{ typeID: 200, quantity: 1 }],
      materials: [{ typeID: 35, quantity: 7 }],
    },
    101: { activity: 'reaction', products: [{ typeID: 201, quantity: 1 }], materials: [] },
  }),
  loadTypes: async () => ({ 35: { name: 'Pyerite' }, 200: { name: 'Widget' } }),
}));

const snapshot = vi.hoisted(() => vi.fn());
vi.mock('@/features/industry/marketData', () => ({ loadMarketSnapshot: snapshot }));

const prices = {
  hubSellMin: { 200: 1_000, 35: 10 },
  hubBuyPrices: { 200: 900, 35: 8 },
  adjustedPrices: { 35: 5 },
  systemCostIndex: 0.05,
  regionalTaxPct: 0,
};

const demand = {
  asOf: '2026-01-01',
  lastSyncedAt: 1,
  days: 30,
  types: new Map([
    [200, { volume: 1, daysWithTrades: 1, orderSum: 1, recentSalePrice: 950, latestDay: null }],
  ]),
};

const items = [100, 101].map((typeId) => ({
  typeId,
  name: 'Blueprint',
  quantity: 1,
  buy: null,
  sell: null,
  contractOnly: true as const,
}));

describe('useAppraisalBlueprints', () => {
  it('prices a manufacturing blueprint and skips other activities', async () => {
    snapshot.mockResolvedValue(prices);
    const { result } = renderHook(() => useAppraisalBlueprints(items, DEFAULT_TRADE_HUB, demand));
    await waitFor(() => expect(result.current(100)).not.toBeNull());
    const build = result.current(100)!;
    expect(build).toMatchObject({
      product: { typeId: 200, name: 'Widget', quantity: 1, buy: 900, sell: 1_000, recentSale: 950 },
      materials: [{ typeId: 35, name: 'Pyerite', quantity: 7, sell: 10 }],
    });
    expect(build.jobFee).toBeCloseTo(35 * (0.05 + 0.04 + 0.0025), 6);
    expect(result.current(101)).toBeNull();
    expect(snapshot).toHaveBeenCalledWith(
      DEFAULT_TRADE_HUB,
      expect.arrayContaining([200, 35]),
      DEFAULT_TRADE_HUB.systemId
    );
  });

  it('leaves the job fee unknown when its inputs did not load', async () => {
    snapshot.mockResolvedValue({ ...prices, systemCostIndex: null });
    const { result } = renderHook(() => useAppraisalBlueprints(items, DEFAULT_TRADE_HUB, null));
    await waitFor(() => expect(result.current(100)).not.toBeNull());
    expect(result.current(100)).toMatchObject({ jobFee: null, product: { recentSale: null } });
  });
});
