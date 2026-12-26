import { useCallback, useMemo } from 'react';
import { loadLiveBooks, type LiveBook } from '@/features/market/liveBooks';
import { useBuyJumps } from '@/features/market/useBuyJumps';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import type { LoyaltyOfferRow } from './offerRows';
import { redemptionBookTypeIds, type RedemptionContext } from './redemptionInput';
import { withLpOf, withLpRows, type WithLp } from './withLp';

const NONE: ReadonlyMap<number, WithLp> = new Map();

export function useWithLp(
  rows: readonly LoyaltyOfferRow[],
  { catalog, hub, priceBasis, skills, standing, playerLp }: Omit<RedemptionContext, 'jumps'>,
  enabled: boolean
): ReadonlyMap<number, WithLp> {
  const picked = useMemo(
    () => (enabled ? withLpRows(rows, playerLp) : []),
    [enabled, rows, playerLp]
  );
  const typeIdsKey = [...new Set(picked.flatMap((row) => redemptionBookTypeIds(row, priceBasis)))]
    .sort((a, b) => a - b)
    .join(',');
  const jumps = useBuyJumps(priceBasis === 'buy' && picked.length > 0 ? hub.systemId : 0);

  const loader = useCallback(async () => {
    const books = new Map<number, LiveBook>();
    const ids = typeIdsKey === '' ? [] : typeIdsKey.split(',').map(Number);
    await loadLiveBooks(
      ids.map((typeId) => ({ hub, typeId })),
      (request, book) => {
        if (book !== 'failed') books.set(request.typeId, book);
      }
    );
    return books;
  }, [hub, typeIdsKey]);
  const load = useKeyedLoad(picked.length === 0 ? null : `${hub.id}:${typeIdsKey}`, loader);
  const books = load.status === 'ready' ? load.data : null;

  return useMemo(() => {
    if (books === null || picked.length === 0) return NONE;
    const context = { catalog, hub, priceBasis, skills, standing, playerLp, jumps };
    return new Map(
      picked.map((row) => [
        row.offer.offer_id,
        withLpOf(row, (typeId) => books.get(typeId), context),
      ])
    );
  }, [books, picked, catalog, hub, priceBasis, skills, standing, playerLp, jumps]);
}
