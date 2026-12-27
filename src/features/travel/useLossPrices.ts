import { useCallback, useMemo } from 'react';
import { utcDayOf } from '@/engine/localDay';
import { sellAtDayEnd } from '@/engine/market/priceHistoryOpen';
import { getHubPricesAt } from '@/features/market/hubPricesAtPercent';
import { loadStoredOpenPrices } from '@/features/market/marketOpenPrices';
import { atPercent } from '@/features/market/pagePricePercents';
import { DEFAULT_PRICE_PERCENT } from '@/features/market/pricePercent';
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
  day: string | null;
  usesToday: boolean;
}

async function loadLossPrices(
  typeIds: readonly number[],
  killDay: string | null,
  { hub, percent }: LossPricing
): Promise<LossPriceRead> {
  const prices = new Map<number, number | null>();
  let day: string | null = null;
  if (killDay !== null) {
    const stored = await Promise.all(typeIds.map((typeId) => loadStoredOpenPrices(typeId)));
    typeIds.forEach((typeId, i) => {
      const series = stored[i]?.stations.get(hub.stationId);
      const sell = series ? sellAtDayEnd(series, killDay) : null;
      if (sell === null) return;
      prices.set(typeId, atPercent(sell.price, percent));
      if (day === null || sell.date > day) day = sell.date;
    });
  }
  const missing = typeIds.filter((typeId) => !prices.has(typeId));
  let usesToday = false;
  if (missing.length > 0) {
    const live = await getHubPricesAt(hub, missing, percent).catch((error: unknown) => {
      if (day === null) throw error;
      return null;
    });
    for (const typeId of missing) {
      const sell = live?.get(typeId)?.sellMin ?? null;
      prices.set(typeId, sell);
      usesToday ||= sell !== null;
    }
  }
  return { prices, day, usesToday };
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
