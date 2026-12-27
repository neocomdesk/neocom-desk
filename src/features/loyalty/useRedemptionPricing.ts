import { useEffect, useMemo, useState } from 'react';
import type { SkillLevels } from '@/engine/industry/types';
import type { ResolvedStandings } from '@/engine/market/standings';
import { priceRedemptions, type RedemptionsResult } from '@/engine/loyalty/redemptions';
import type { BlueprintCatalog } from '@/features/industry/blueprintCatalog';
import { getLiveBook, type LiveBook } from '@/features/market/liveBooks';
import { useBuyJumps } from '@/features/market/useBuyJumps';
import type { TradeHub } from '@/market/hubs';
import type { LoyaltyOfferRow } from './offerRows';
import { redemptionBookTypeIds, redemptionInput } from './redemptionInput';
import type { PriceBasis } from './priceBasis';

interface Args {
  row: LoyaltyOfferRow;
  catalog: BlueprintCatalog | null;
  hub: TradeHub;
  redemptions: number;
  priceBasis: PriceBasis;
  skills: SkillLevels;
  standing: ResolvedStandings | undefined;
  playerLp: number | null;
}

type Books = ReadonlyMap<string, LiveBook | 'failed'>;

const bookKey = (hub: TradeHub, typeId: number): string => `${hub.stationId}:${typeId}`;

export function useRedemptionPricing({
  row,
  catalog,
  hub,
  redemptions,
  priceBasis,
  skills,
  standing,
  playerLp,
}: Args): { result: RedemptionsResult | null; loading: boolean } {
  const instant = priceBasis === 'buy';
  const typeIdsKey = redemptionBookTypeIds(row, priceBasis).join(',');
  const [books, setBooks] = useState<Books>(new Map());
  const jumps = useBuyJumps(redemptions > 1 && instant ? hub.systemId : 0);

  const active = redemptions > 1;
  useEffect(() => {
    if (!active || typeIdsKey === '') return;
    let cancelled = false;
    for (const typeId of typeIdsKey.split(',').map(Number)) {
      getLiveBook({ hub, typeId }).then(
        (book) => {
          if (!cancelled) setBooks((prev) => new Map(prev).set(bookKey(hub, typeId), book));
        },
        () => {
          if (!cancelled) setBooks((prev) => new Map(prev).set(bookKey(hub, typeId), 'failed'));
        }
      );
    }
    return () => {
      cancelled = true;
    };
  }, [active, typeIdsKey, hub]);

  return useMemo(() => {
    if (redemptions <= 1) return { result: null, loading: false };
    const bookOf = (typeId: number) => {
      const book = books.get(bookKey(hub, typeId));
      return book === 'failed' ? undefined : book;
    };
    const loading = redemptionBookTypeIds(row, priceBasis).some(
      (id) => !books.has(bookKey(hub, id))
    );
    const result = priceRedemptions(
      redemptionInput(row, redemptions, bookOf, {
        catalog,
        hub,
        priceBasis,
        skills,
        standing,
        playerLp,
        jumps,
      })
    );
    return { result, loading };
  }, [redemptions, row, catalog, hub, priceBasis, books, jumps, skills, standing, playerLp]);
}
