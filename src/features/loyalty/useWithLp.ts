import { useCallback, useEffect, useMemo, useRef } from 'react';
import { loadLiveBooks, type LiveBook } from '@/features/market/liveBooks';
import { useBuyJumps } from '@/features/market/useBuyJumps';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import type { LoyaltyOfferRow } from './offerRows';
import { redemptionBookTypeIds, type RedemptionContext } from './redemptionInput';
import { withLpOf, withLpRows, type WithLp } from './withLp';

export type WithLpState = WithLp | 'loading' | 'failed';

const NONE: ReadonlyMap<number, WithLpState> = new Map();

export function useWithLp(
  rows: readonly LoyaltyOfferRow[],
  { catalog, hub, priceBasis, skills, standing, playerLp }: Omit<RedemptionContext, 'jumps'>,
  enabled: boolean
): ReadonlyMap<number, WithLpState> {
  const picked = useMemo(
    () => (enabled ? withLpRows(rows, playerLp) : []),
    [enabled, rows, playerLp]
  );
  const typeIdsKey = [...new Set(picked.flatMap((row) => redemptionBookTypeIds(row, priceBasis)))]
    .sort((a, b) => a - b)
    .join(',');
  const jumps = useBuyJumps(priceBasis === 'buy' && picked.length > 0 ? hub.systemId : 0);

  const key = picked.length === 0 ? null : `${hub.id}:${typeIdsKey}`;
  const wanted = useRef(key);
  useEffect(() => {
    wanted.current = key;
    return () => {
      wanted.current = null;
    };
  }, [key]);

  const loader = useCallback(async () => {
    const mine = `${hub.id}:${typeIdsKey}`;
    const books = new Map<number, LiveBook>();
    const ids = typeIdsKey === '' ? [] : typeIdsKey.split(',').map(Number);
    await loadLiveBooks(
      ids.map((typeId) => ({ hub, typeId })),
      (request, book) => {
        if (book !== 'failed') books.set(request.typeId, book);
      },
      { isCancelled: () => wanted.current !== mine }
    );
    return books;
  }, [hub, typeIdsKey]);
  const load = useKeyedLoad(key, loader);
  const books = load.status === 'ready' ? load.data : null;

  return useMemo(() => {
    if (picked.length === 0) return NONE;
    if (books === null)
      return new Map(picked.map((row) => [row.offer.offer_id, 'loading' as const]));
    const context = { catalog, hub, priceBasis, skills, standing, playerLp, jumps };
    return new Map(
      picked.map((row) => [
        row.offer.offer_id,
        redemptionBookTypeIds(row, priceBasis).every((id) => books.has(id))
          ? withLpOf(row, (typeId) => books.get(typeId), context)
          : ('failed' as const),
      ])
    );
  }, [books, picked, catalog, hub, priceBasis, skills, standing, playerLp, jumps]);
}
