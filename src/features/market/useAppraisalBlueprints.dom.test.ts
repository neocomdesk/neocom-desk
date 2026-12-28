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

vi.mock('@/market/prices', () => ({
  getHubPrices: async () =>
    new Map([
      [200, { buyMax: 900, sellMin: 1_000 }],
      [35, { buyMax: 8, sellMin: 10 }],
    ]),
}));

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
    const { result } = renderHook(() => useAppraisalBlueprints(items, DEFAULT_TRADE_HUB));
    await waitFor(() => expect(result.current(100)).not.toBeNull());
    expect(result.current(100)).toEqual({
      product: { typeId: 200, name: 'Widget', quantity: 1, buy: 900, sell: 1_000 },
      materials: [{ typeId: 35, name: 'Pyerite', quantity: 7, sell: 10 }],
    });
    expect(result.current(101)).toBeNull();
  });
});
