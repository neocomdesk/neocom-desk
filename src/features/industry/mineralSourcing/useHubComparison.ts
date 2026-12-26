import { useCallback, useState } from 'react';
import { hubBasket, quoteBasket, type HubBook, type HubQuote } from '@/engine/industry/hubCompare';
import type { BuyableOre, OreOrdering } from '@/engine/industry/oreBuyPlan';
import { getOrderBook, ORDER_BOOK_FANOUT_CONCURRENCY } from '@/features/market/orderBook';
import { mapWithConcurrencyLimit } from '@/lib/concurrency';
import { useKeptLoad, useKeyedLoad } from '@/lib/useAsyncLoad';
import { COMPARED_HUBS, type TradeHub } from '@/market/hubs';
import { getHubPricesWithStatus } from '@/market/prices';

const HUB_CONCURRENCY = 2;

export interface HubCompareInput {
  needs: Readonly<Record<number, number>>;
  ores: readonly BuyableOre[];
  ids: number[];
  mineralVolume: Readonly<Record<number, number>>;
  ordering: OreOrdering;
  buyAs: 'ore' | 'minerals';
}

function failedQuote(hub: TradeHub): HubQuote {
  return quoteBasket({
    hubId: hub.id,
    stationId: hub.stationId,
    basket: [],
    books: new Map(),
    pricesFailed: true,
  });
}

async function quoteHub(hub: TradeHub, input: HubCompareInput): Promise<HubQuote> {
  const { prices, unreachable, stale } = await getHubPricesWithStatus(hub, input.ids, Date.now, {
    allowStale: false,
  });
  if (unreachable) return failedQuote(hub);
  const sellNow: Record<number, number> = {};
  const directPrices: Record<number, number> = {};
  for (const [id, price] of prices) {
    if (price.buyMax) sellNow[id] = price.buyMax;
    if (price.sellMin) directPrices[id] = price.sellMin;
  }
  const basket = hubBasket({
    ...input,
    ores: input.ores.map((ore) => ({
      ...ore,
      unitPrice: prices.get(ore.typeId)?.sellMin || null,
    })),
    mineralPrices: sellNow,
    directPrices,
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
    pricesStale: stale,
  });
}

async function loadHubQuotes(input: HubCompareInput): Promise<HubQuote[]> {
  const quotes: HubQuote[] = [];
  await mapWithConcurrencyLimit(
    COMPARED_HUBS.map((hub, index) => ({ hub, index })),
    HUB_CONCURRENCY,
    async ({ hub, index }) => {
      quotes[index] = await quoteHub(hub, input).catch(() => failedQuote(hub));
    }
  );
  return quotes;
}

function signatureOf({ needs, ores, ordering, buyAs }: HubCompareInput): string {
  return JSON.stringify([needs, ores.map((o) => [o.typeId, o.efficiency]), ordering, buyAs]);
}

export function useHubComparison(open: boolean) {
  const [asked, setAsked] = useState<{ key: string; at: number; input: HubCompareInput } | null>(
    null
  );
  if (!open && asked) setAsked(null);
  const loader = useCallback(() => loadHubQuotes(asked!.input), [asked]);
  const load = useKeyedLoad(asked ? `${asked.key}#${asked.at}` : null, loader);
  const kept = useKeptLoad(load, asked?.key ?? '');
  return {
    ask: (input: HubCompareInput) => setAsked({ key: signatureOf(input), at: Date.now(), input }),
    status: (input: HubCompareInput) =>
      asked?.key === signatureOf(input) ? load.status : ('idle' as const),
    quotes: (input: HubCompareInput) => (asked?.key === signatureOf(input) ? kept.data : undefined),
  };
}

export type HubComparison = ReturnType<typeof useHubComparison>;
