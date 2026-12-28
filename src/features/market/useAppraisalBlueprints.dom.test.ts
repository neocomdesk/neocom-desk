// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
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

const held = vi.hoisted(() => vi.fn());
vi.mock('./ownedBlueprintCopies', () => ({ loadOwnedBlueprintCopies: held }));

const facility = vi.hoisted(() => vi.fn());
vi.mock('@/features/industry/facilityDefaults', () => ({
  loadActivityFacilityDefaults: facility,
}));

const latestPlan = vi.hoisted(() => vi.fn());
vi.mock('@/features/industry/buildPlanStore', () => ({ loadLatestBuildPlan: latestPlan }));

const npcStation = { facility: 'npcStation', rigFit: [], facilityTaxPct: null };
beforeEach(() => {
  held.mockResolvedValue(new Map());
  facility.mockResolvedValue({ manufacturing: npcStation });
  latestPlan.mockResolvedValue(null);
});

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
    const { result } = renderHook(() =>
      useAppraisalBlueprints(items, DEFAULT_TRADE_HUB, demand, 1)
    );
    await waitFor(() => expect(result.current.lookup(100, 1)).not.toBeNull());
    const build = result.current.lookup(100, 1)!;
    expect(build).toMatchObject({
      product: { typeId: 200, name: 'Widget', quantity: 1, buy: 900, sell: 1_000, recentSale: 950 },
      materials: [{ typeId: 35, name: 'Pyerite', quantity: 7, sell: 10 }],
    });
    expect(build.jobFee).toBeCloseTo(35 * (0.05 + 0.04 + 0.0025), 6);
    expect(result.current.lookup(101, 1)).toBeNull();
    expect(snapshot).toHaveBeenCalledWith(
      DEFAULT_TRADE_HUB,
      expect.arrayContaining([200, 35]),
      DEFAULT_TRADE_HUB.systemId
    );
  });

  it('leaves the job fee unknown when its inputs did not load', async () => {
    snapshot.mockResolvedValue({ ...prices, systemCostIndex: null });
    const { result } = renderHook(() => useAppraisalBlueprints(items, DEFAULT_TRADE_HUB, null, 1));
    await waitFor(() => expect(result.current.lookup(100, 1)).not.toBeNull());
    expect(result.current.lookup(100, 1)).toMatchObject({
      jobFee: null,
      product: { recentSale: null },
    });
  });

  it('builds with the runs and ME of a copy the pilot holds', async () => {
    snapshot.mockResolvedValue(prices);
    held.mockResolvedValue(new Map([[100, [{ runs: 10, me: 10 }]]]));
    const { result } = renderHook(() => useAppraisalBlueprints(items, DEFAULT_TRADE_HUB, null, 1));
    await waitFor(() => expect(result.current.lookup(100, 1)).not.toBeNull());
    const build = result.current.lookup(100, 1)!;
    expect(build).toMatchObject({
      product: { quantity: 10 },
      materials: [{ typeId: 35, quantity: 63 }],
      copy: { copies: 1, runs: 10, me: 10 },
    });
    expect(build.jobFee).toBeCloseTo(350 * (0.05 + 0.04 + 0.0025), 6);
  });

  it('builds nothing with a fee when the system has no cost index', async () => {
    snapshot.mockResolvedValue({ ...prices, systemCostIndex: 0, systemCostIndexMissing: true });
    const { result } = renderHook(() => useAppraisalBlueprints(items, DEFAULT_TRADE_HUB, null, 1));
    await waitFor(() => expect(result.current.lookup(100, 1)).not.toBeNull());
    expect(result.current.lookup(100, 1)?.jobFee).toBeNull();
  });

  it('takes the location of the latest plan when none was set by hand', async () => {
    snapshot.mockResolvedValue(prices);
    latestPlan.mockResolvedValue({
      facility: 'azbel',
      rigFit: [],
      buildSystemId: 30000002,
      buildSystemName: 'Elsewhere',
    });
    const { result } = renderHook(() => useAppraisalBlueprints(items, DEFAULT_TRADE_HUB, null, 1));
    await waitFor(() => expect(result.current.lookup(100, 1)).not.toBeNull());
    expect(latestPlan).toHaveBeenCalledWith(1);
    expect(result.current.site).toEqual({ facility: 'azbel', system: 'Elsewhere' });
  });

  it('runs the job where the pilot last built', async () => {
    snapshot.mockResolvedValue(prices);
    facility.mockResolvedValue({
      manufacturing: {
        facility: 'raitaru',
        rigFit: [],
        facilityTaxPct: 1,
        buildSystemId: 30000001,
        buildSystemName: 'Somewhere',
      },
    });
    const { result } = renderHook(() => useAppraisalBlueprints(items, DEFAULT_TRADE_HUB, null, 1));
    await waitFor(() => expect(result.current.lookup(100, 1)).not.toBeNull());
    expect(snapshot).toHaveBeenLastCalledWith(DEFAULT_TRADE_HUB, expect.anything(), 30000001);
    expect(result.current.site).toEqual({ facility: 'raitaru', system: 'Somewhere' });
    expect(result.current.lookup(100, 10)!.materials[0]?.quantity).toBe(70);
  });
});
