import { useCallback, useMemo } from 'react';
import { PRICE_ZONE_ITEM_LIMIT } from '@/engine/market/priceZones';
import { loadMarketTypes } from '@/sde/loadMarketSde';
import { useBatchedMap } from '@/lib/useBatchedMap';
import { DAILY_HISTORY_STALE_MS, loadPriceVsMedian } from './priceVsMedian';

let tradable: Promise<ReadonlySet<number>> | null = null;

function tradableTypeIds(): Promise<ReadonlySet<number>> {
  tradable ??= loadMarketTypes()
    .then((types) => new Set(types.map((type) => type.typeId)))
    .catch((err: unknown) => {
      tradable = null;
      throw err;
    });
  return tradable;
}

export function useVsMedianByType(
  typeIds: readonly number[],
  regionId: number | null
): ReadonlyMap<number, number> {
  const key =
    regionId === null
      ? ''
      : [...new Set(typeIds)]
          .slice(0, PRICE_ZONE_ITEM_LIMIT)
          .sort((a, b) => a - b)
          .join(',');
  const load = useCallback(
    async (entry: string) => {
      const known = await tradableTypeIds().catch(() => null);
      if (regionId === null || !known?.has(Number(entry))) return null;
      return loadPriceVsMedian(regionId, Number(entry), Date.now(), DAILY_HISTORY_STALE_MS);
    },
    [regionId]
  );
  const { values } = useBatchedMap(key, load);
  return useMemo(
    () =>
      new Map(
        [...values].flatMap(([id, pct]) => (pct === null ? [] : [[Number(id), pct] as const]))
      ),
    [values]
  );
}
