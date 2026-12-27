import { useCallback, useState } from 'react';
import {
  bestQuote,
  hubBaskets,
  quoteBasket,
  type HubBook,
  type HubQuote,
} from '@/engine/industry/hubCompare';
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
  reprocessingTaxRate: number;
  direct: { hubId: string; ice: boolean } | null;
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
  const baskets = hubBaskets(
    {
      ...input,
      ores: input.ores.map((ore) => ({
        ...ore,
        unitPrice: prices.get(ore.typeId)?.sellMin || null,
      })),
      mineralPrices: sellNow,
      directPrices,
    },
    input.direct?.hubId === hub.id ? input.direct.ice : null
  );
  const typeIds = [...new Set(baskets.flat().map((line) => line.typeId))];
  const books = new Map<number, HubBook>();
  await mapWithConcurrencyLimit(typeIds, ORDER_BOOK_FANOUT_CONCURRENCY, async (typeId) => {
    try {
      books.set(typeId, await getOrderBook(hub.regionId, typeId));
    } catch {}
  });
  const quotes = baskets.map((basket) =>
    quoteBasket({ hubId: hub.id, stationId: hub.stationId, basket, books, pricesStale: stale })
  );
  return bestQuote(quotes, input.ordering);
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

function signatureOf(input: HubCompareInput): string {
  const { needs, ores, ordering, buyAs, reprocessingTaxRate, direct } = input;
  const yields = ores.map((o) => [o.typeId, o.efficiency]);
  return JSON.stringify([needs, yields, ordering, buyAs, reprocessingTaxRate, direct]);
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
