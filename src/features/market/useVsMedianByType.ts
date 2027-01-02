import { useCallback, useMemo, useState } from 'react';
import { loadMarketTypes } from '@/sde/loadMarketSde';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import { useBatchedMap } from '@/lib/useBatchedMap';
import { DAILY_HISTORY_STALE_MS, readPriceVsMedian } from './priceVsMedian';

export const VS_MEDIAN_SCAN_LIMIT = 100;

async function loadTradableTypeIds(): Promise<ReadonlySet<number>> {
  return new Set((await loadMarketTypes()).map((type) => type.typeId));
}

export interface VsMedianScan {
  byType: ReadonlyMap<number, number>;
  total: number;
  checked: number;
  pending: number;
  failed: number;
  loading: boolean;
  unavailable: boolean;
  retry: () => void;
}

export function useVsMedianScan(
  typeIds: readonly number[],
  regionId: number | null,
  limit: number = VS_MEDIAN_SCAN_LIMIT
): VsMedianScan {
  const tradable = useAsyncLoad(loadTradableTypeIds);
  const [attempt, setAttempt] = useState(0);
  const known = tradable.data;
  const candidates = known ? [...new Set(typeIds)].filter((id) => known.has(id)) : [];
  const key =
    regionId === null
      ? ''
      : candidates
          .slice(0, limit)
          .sort((a, b) => a - b)
          .join(',');
  const load = useCallback(
    async (entry: string) =>
      regionId === null || attempt < 0
        ? null
        : readPriceVsMedian(regionId, Number(entry), Date.now(), DAILY_HISTORY_STALE_MS),
    [regionId, attempt]
  );
  const { values, pending } = useBatchedMap(key, load);
  const read = useMemo(
    () => ({
      byType: new Map(
        [...values].flatMap(([id, pct]) =>
          typeof pct === 'number' ? [[Number(id), pct] as const] : []
        )
      ),
      failed: [...values.values()].filter((pct) => pct === 'failed').length,
    }),
    [values]
  );
  const asked = key === '' ? 0 : Math.min(limit, candidates.length);
  return {
    ...read,
    total: candidates.length,
    checked: asked - pending,
    pending,
    loading: tradable.status === 'loading' || regionId === null,
    unavailable: tradable.status === 'failed',
    retry: () => {
      tradable.retry();
      setAttempt((n) => n + 1);
    },
  };
}
