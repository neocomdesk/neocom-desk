import { describe, expect, it } from 'vitest';
import {
  bestQuote,
  compareQuotes,
  hubBasket,
  hubBaskets,
  quoteBasket,
  type HubBook,
  type HubQuote,
} from './hubCompare';
import type { BuyableOre } from './oreBuyPlan';

const STATION = 1;
const book = (levels: [price: number, units: number][], fetchedAt = 1000): HubBook => ({
  fetchedAt,
  truncated: false,
  orders: levels.map(([price, units], i) => ({
    order_id: i,
    is_buy_order: false,
    location_id: STATION,
    price,
    volume_remain: units,
    min_volume: 1,
  })),
});
const line = { typeId: 34, units: 100, volume: 1 };
const quote = (hubId: string, books: [number, HubBook][], status = {}) =>
  quoteBasket({
    hubId,
    stationId: STATION,
    basket: [line],
    books: new Map(books),
    ...status,
  });

describe('quoteBasket', () => {
  it('weighs cost across price levels', () => {
    const result = quote('jita', [
      [
        34,
        book([
          [5, 60],
          [10, 500],
        ]),
      ],
    ]);
    expect(result.total).toBe(60 * 5 + 40 * 10);
    expect(result.problem).toBeNull();
  });

  it('has no total for a partial fill, a missing book, or another station', () => {
    expect(quote('a', [[34, book([[1, 99]])]])).toMatchObject({ total: null, problem: 'short' });
    expect(quote('b', [])).toMatchObject({ total: null, problem: 'failed' });
    expect(quote('c', [[34, book([])]])).toMatchObject({ total: null, problem: 'noOrders' });
  });

  it('refuses a truncated book, unreachable prices and stale prices', () => {
    const full = book([[1, 500]]);
    expect(quote('a', [[34, { ...full, truncated: true }]]).problem).toBe('failed');
    expect(quote('b', [[34, full]], { pricesFailed: true }).problem).toBe('failed');
    expect(quote('c', [[34, full]], { pricesStale: true }).problem).toBe('stale');
  });
});

describe('compareQuotes', () => {
  const cheap = quote('amarr', [[34, book([[4, 500]])]]);
  const base = quote('jita', [[34, book([[5, 500]])]]);
  const partial = quote('hek', [[34, book([[1, 10]])]]);

  it('picks the lowest complete quote and measures against the selected hub', () => {
    const rows = compareQuotes([base, cheap, partial], 'jita', 1000, 500);
    expect(rows.map((r) => [r.hubId, r.best, r.delta])).toEqual([
      ['jita', false, null],
      ['amarr', true, -100],
      ['hek', false, null],
    ]);
  });

  it('suppresses deltas when the baseline is incomplete', () => {
    const rows = compareQuotes([cheap, partial], 'hek', 1000, 500);
    expect(rows.every((r) => r.delta === null)).toBe(true);
  });

  it('never lets a quote older than the limit win', () => {
    const rows = compareQuotes([base, cheap], 'jita', 2000, 500);
    expect(rows.every((r) => r.problem === 'stale' && !r.best)).toBe(true);
  });
});

describe('hubBasket', () => {
  const veldspar: BuyableOre = {
    typeId: 28430,
    portionSize: 100,
    materials: [{ typeId: 34, quantity: 400 }],
    efficiency: 1,
    unitPrice: 5,
    unitVolume: 0.15,
  };
  const input = {
    needs: { 34: 400, 35: 10 },
    ores: [veldspar],
    ordering: 'cost' as const,
    mineralPrices: {},
    mineralVolume: { 34: 0.01, 35: 0.01 },
  };

  it('buys ore, with uncoverable minerals as minerals', () => {
    expect(hubBasket({ ...input, buyAs: 'ore' }).map((l) => [l.typeId, l.units])).toEqual([
      [28430, 100],
      [35, 10],
    ]);
  });

  it('buys every need as minerals', () => {
    expect(hubBasket({ ...input, buyAs: 'minerals' }).map((l) => [l.typeId, l.units])).toEqual([
      [34, 400],
      [35, 10],
    ]);
  });
});

describe('hubBaskets', () => {
  const HELIUM = 16274;
  const ore = (typeId: number, gives: number) => ({
    typeId,
    portionSize: 1,
    materials: [{ typeId: gives, quantity: 100 }],
    efficiency: 0.5,
    unitPrice: 10,
    unitVolume: 1,
  });
  const input = {
    needs: { 34: 100, [HELIUM]: 100 },
    ores: [ore(1, 34), ore(2, HELIUM)],
    ordering: 'cost' as const,
    mineralPrices: {},
    mineralVolume: {},
    buyAs: 'ore' as const,
  };
  const ids = (baskets: { typeId: number }[][]) => baskets.map((b) => b.map((l) => l.typeId));

  it('tries each side direct at a hub that has not been judged', () => {
    expect(ids(hubBaskets(input, null))).toEqual([
      [1, 2],
      [1, HELIUM],
      [2, 34],
    ]);
  });

  it('keeps the side already chosen and has one basket for one side', () => {
    expect(ids(hubBaskets(input, true))).toEqual([[1, HELIUM]]);
    expect(ids(hubBaskets({ ...input, needs: { 34: 100 } }, null))).toEqual([[1]]);
  });

  it('takes the lowest complete quote', () => {
    const quote = (total: number | null): HubQuote => ({
      hubId: 'jita',
      lines: [],
      total,
      volume: 0,
      fetchedAt: 0,
      problem: null,
    });
    expect(bestQuote([quote(null), quote(9), quote(5)], 'cost').total).toBe(5);
    expect(bestQuote([quote(null), quote(9), quote(5)], 'volume').total).toBe(9);
    expect(bestQuote([quote(null)], 'cost').total).toBeNull();
  });
});
