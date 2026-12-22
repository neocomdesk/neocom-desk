import { useCallback, useState } from 'react';
import { hubBasket, quoteBasket, type HubBook, type HubQuote } from '@/engine/industry/hubCompare';
import type { BuyableOre, OreOrdering } from '@/engine/industry/oreBuyPlan';
import { getOrderBook, ORDER_BOOK_FANOUT_CONCURRENCY } from '@/features/market/orderBook';
import { mapWithConcurrencyLimit } from '@/lib/concurrency';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { TRADE_HUBS, type TradeHub } from '@/market/hubs';
import { getStationPricesWithStatus } from '@/market/prices';

export const COMPARED_HUBS = TRADE_HUBS.filter((hub) => hub.compared);

const HUB_CONCURRENCY = 2;

export interface HubCompareInput {
  needs: Readonly<Record<number, number>>;
  ores: readonly BuyableOre[];
  ids: number[];
  mineralVolume: Readonly<Record<number, number>>;
  ordering: OreOrdering;
  buyAs: 'ore' | 'minerals';
}

async function quoteHub(hub: TradeHub, input: HubCompareInput): Promise<HubQuote> {
  const { prices, unreachable, stale } = await getStationPricesWithStatus(
    hub.stationId,
    input.ids,
    Date.now,
    { allowStale: false }
  );
  const sellNow: Record<number, number> = {};
  for (const [id, price] of prices) if (price.buyMax) sellNow[id] = price.buyMax;
  const basket = hubBasket({
    ...input,
    ores: input.ores.map((ore) => ({
      ...ore,
      unitPrice: prices.get(ore.typeId)?.sellMin || null,
    })),
    mineralPrices: sellNow,
  });
  const books = new Map<number, HubBook>();
  await mapWithConcurrencyLimit(basket, ORDER_BOOK_FANOUT_CONCURRENCY, async ({ typeId }) => {
    try {
      books.set(typeId, await getOrderBook(hub.regionId, typeId));
    } catch {}
  });
  return quoteBasket({
    hubId: hub.id,
    stationId: hub.stationId,
    basket,
    books,
    pricesFailed: unreachable,
    pricesStale: stale,
  });
}

async function loadHubQuotes(input: HubCompareInput): Promise<HubQuote[]> {
  const quotes: HubQuote[] = [];
  await mapWithConcurrencyLimit(
    COMPARED_HUBS.map((hub, index) => ({ hub, index })),
    HUB_CONCURRENCY,
    async ({ hub, index }) => {
      quotes[index] = await quoteHub(hub, input).catch(() =>
        quoteBasket({
          hubId: hub.id,
          stationId: hub.stationId,
          basket: [],
          books: new Map(),
          pricesFailed: true,
        })
      );
    }
  );
  return quotes;
}

function signatureOf({ needs, ores, ordering, buyAs }: HubCompareInput): string {
  return JSON.stringify([needs, ores.map((o) => [o.typeId, o.efficiency]), ordering, buyAs]);
}

export function useHubComparison(open: boolean) {
  const [asked, setAsked] = useState<{ key: string; input: HubCompareInput } | null>(null);
  if (!open && asked) setAsked(null);
  const loader = useCallback(() => loadHubQuotes(asked!.input), [asked]);
  const load = useKeyedLoad(asked?.key ?? null, loader);
  return {
    ask: (input: HubCompareInput) => {
      const key = signatureOf(input);
      if (asked?.key === key) load.retry();
      else setAsked({ key, input });
    },
    status: (input: HubCompareInput) =>
      asked?.key === signatureOf(input) ? load.status : ('idle' as const),
    quotes: (input: HubCompareInput) => (asked?.key === signatureOf(input) ? load.data : undefined),
  };
}

export type HubComparison = ReturnType<typeof useHubComparison>;
