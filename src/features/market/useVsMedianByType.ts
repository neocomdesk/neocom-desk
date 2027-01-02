import { useCallback, useMemo } from 'react';
import { PRICE_ZONE_ITEM_LIMIT } from '@/engine/market/priceZones';
import { loadMarketTypes } from '@/sde/loadMarketSde';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import { useBatchedMap } from '@/lib/useBatchedMap';
import { DAILY_HISTORY_STALE_MS, loadPriceVsMedian } from './priceVsMedian';

async function loadTradableTypeIds(): Promise<ReadonlySet<number>> {
  return new Set((await loadMarketTypes()).map((type) => type.typeId));
}

export interface VsMedianScan {
  byType: ReadonlyMap<number, number>;
  total: number;
  checked: number;
  pending: number;
}

export function useVsMedianScan(
  typeIds: readonly number[],
  regionId: number | null,
  limit: number = PRICE_ZONE_ITEM_LIMIT
): VsMedianScan {
  const tradable = useAsyncLoad(loadTradableTypeIds).data;
  const candidates = tradable ? [...new Set(typeIds)].filter((id) => tradable.has(id)) : [];
  const key =
    regionId === null
      ? ''
      : candidates
          .slice(0, limit)
          .sort((a, b) => a - b)
          .join(',');
  const load = useCallback(
    async (entry: string) =>
      regionId === null
        ? null
        : loadPriceVsMedian(regionId, Number(entry), Date.now(), DAILY_HISTORY_STALE_MS),
    [regionId]
  );
  const { values, pending } = useBatchedMap(key, load);
  const byType = useMemo(
    () =>
      new Map(
        [...values].flatMap(([id, pct]) => (pct === null ? [] : [[Number(id), pct] as const]))
      ),
    [values]
  );
  const asked = key === '' ? 0 : Math.min(limit, candidates.length);
  return { byType, total: candidates.length, checked: asked - pending, pending };
}

export function useVsMedianByType(
  typeIds: readonly number[],
  regionId: number | null
): ReadonlyMap<number, number> {
  return useVsMedianScan(typeIds, regionId).byType;
}
