import { useCallback, useMemo } from 'react';
import { utcDayOf } from '@/engine/localDay';
import { sellAtDayEnd } from '@/engine/market/priceHistoryOpen';
import { getHubPricesAt } from '@/features/market/hubPricesAtPercent';
import { loadStoredOpenPrices } from '@/features/market/marketOpenPrices';
import { atPercent } from '@/features/market/pagePricePercents';
import { DEFAULT_PRICE_PERCENT } from '@/features/market/pricePercent';
import { ESI_FANOUT_CONCURRENCY, mapWithConcurrencyLimit } from '@/lib/concurrency';
import { idSetKey } from '@/lib/idSetKey';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import type { KillmailDetail } from '@/lib/zkillboard';
import { DEFAULT_TRADE_HUB, getTradeHub, type TradeHub } from '@/market/hubs';

export interface LossPricing {
  hub: TradeHub;
  percent: number;
}

export const JITA_PRICING: LossPricing = {
  hub: getTradeHub('jita') ?? DEFAULT_TRADE_HUB,
  percent: DEFAULT_PRICE_PERCENT,
};

export type LossPrices = ReadonlyMap<number, number | null>;

export interface LossPriceRead {
  prices: LossPrices;
  newestDay: string | null;
  usesToday: boolean;
}

async function storedDayEndSells(
  typeIds: readonly number[],
  killDay: string,
  stationId: number
): Promise<Map<number, { date: string; price: number }>> {
  const sells = new Map<number, { date: string; price: number }>();
  await mapWithConcurrencyLimit(typeIds, ESI_FANOUT_CONCURRENCY, async (typeId) => {
    const series = (await loadStoredOpenPrices(typeId))?.stations.get(stationId);
    const sell = series ? sellAtDayEnd(series, killDay) : null;
    if (sell !== null) sells.set(typeId, sell);
  });
  return sells;
}

async function loadLossPrices(
  typeIds: readonly number[],
  killDay: string | null,
  { hub, percent }: LossPricing
): Promise<LossPriceRead> {
  const stored =
    killDay === null
      ? new Map<number, { date: string; price: number }>()
      : await storedDayEndSells(typeIds, killDay, hub.stationId);
  const missing = typeIds.filter((typeId) => !stored.has(typeId));
  const live = missing.length > 0 ? await getHubPricesAt(hub, missing, percent) : null;
  const liveSells = missing.map((typeId) => [typeId, live?.get(typeId)?.sellMin ?? null] as const);
  const daySells = [...stored].map(
    ([typeId, { price }]) => [typeId, atPercent(price, percent)] as const
  );
  return {
    prices: new Map<number, number | null>([...daySells, ...liveSells]),
    newestDay:
      [...stored.values()]
        .map(({ date }) => date)
        .sort()
        .at(-1) ?? null,
    usesToday: liveSells.some(([, sell]) => sell !== null),
  };
}

export function useLossPrices(detail: KillmailDetail | null, pricing: LossPricing) {
  const { hub, percent } = pricing;
  const typeKey = useMemo(() => {
    if (detail === null) return null;
    const ids = new Set([detail.victim.ship_type_id]);
    for (const item of detail.victim.items ?? []) ids.add(item.item_type_id);
    return idSetKey(ids);
  }, [detail]);
  const killDay = detail?.time ? utcDayOf(detail.time) : null;

  const load = useCallback(
    () => loadLossPrices((typeKey ?? '').split(',').map(Number), killDay, { hub, percent }),
    [typeKey, killDay, hub, percent]
  );
  return useKeyedLoad(
    typeKey === null ? null : `${hub.id}:${percent}:${killDay ?? ''}:${typeKey}`,
    load
  );
}
