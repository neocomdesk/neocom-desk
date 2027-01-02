import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useVsMedianScan } from './useVsMedianByType';

vi.mock('@/sde/loadMarketSde', () => ({
  loadMarketTypes: vi.fn(async () => Array.from({ length: 5 }, (_, i) => ({ typeId: i + 1 }))),
}));
vi.mock('./priceVsMedian', () => ({
  DAILY_HISTORY_STALE_MS: 0,
  readPriceVsMedian: vi.fn(async (_region: number, typeId: number) =>
    typeId === 2 ? 'failed' : typeId * 10
  ),
}));

describe('useVsMedianScan', () => {
  it('is still loading, not empty, until it knows the region', () => {
    const { result } = renderHook(() => useVsMedianScan([1], null));
    expect(result.current.loading).toBe(true);
  });

  it('checks only the first types up to the limit and counts the rest', async () => {
    const ids = [3, 2, 99, 3, 1, 4];
    const { result } = renderHook(() => useVsMedianScan(ids, 10000002, 2));
    await waitFor(() => expect(result.current.checked).toBe(2));
    expect(result.current).toMatchObject({ total: 4, pending: 0, failed: 1 });
    expect([...result.current.byType]).toEqual([[3, 30]]);
  });
});
