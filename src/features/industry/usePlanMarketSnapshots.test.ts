// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TRADE_HUBS } from '@/market/hubs';
import { usePlanMarketSnapshots } from './usePlanMarketSnapshots';

const esi = {
  hubPrices: { 587: 378_000 },
  hubSellMin: { 587: 420_000 },
  systemCostIndex: 0.02,
  adjustedPrices: {},
};

vi.mock('./useMarketSnapshot', () => ({
  useMarketSnapshot: () => ({ snapshot: esi, fetchedAt: undefined, loading: false }),
}));

describe('usePlanMarketSnapshots', () => {
  it("keeps the hub price apart from the plan's own Sale price", () => {
    const { result } = renderHook(() =>
      usePlanMarketSnapshots(
        TRADE_HUBS[0],
        [587],
        undefined,
        undefined,
        'manufacturing',
        undefined,
        587,
        900_000,
        0
      )
    );
    expect(result.current.snapshot?.hubPrices[587]).toBe(900_000);
    expect(result.current.hubSellPrice).toBe(420_000);
  });
});
