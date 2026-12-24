import { useCallback, useMemo } from 'react';
import { getHubPricesAt } from '@/features/market/hubPricesAtPercent';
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

export function useLossPrices(detail: KillmailDetail | null, { hub, percent }: LossPricing) {
  const typeKey = useMemo(() => {
    if (detail === null) return null;
    const ids = new Set([detail.victim.ship_type_id]);
    for (const item of detail.victim.items ?? []) ids.add(item.item_type_id);
    return idSetKey(ids);
  }, [detail]);

  const load = useCallback(
    () =>
      getHubPricesAt(hub, (typeKey ?? '').split(',').map(Number), percent).then(
        (aggregates): LossPrices =>
          new Map([...aggregates].map(([id, aggregate]) => [id, aggregate?.sellMin ?? null]))
      ),
    [typeKey, hub, percent]
  );
  return useKeyedLoad(typeKey === null ? null : `${hub.id}:${percent}:${typeKey}`, load);
}
