import { describe, expect, it } from 'vitest';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { utcDay } from '../localDay';
import { itemFacts, type FactOrder } from './itemFacts';
import type { MarketHistoryPoint } from './priceHistory';

const NOW = Date.parse('2026-06-01T12:00:00Z');

function days(count: number, over: { latest?: number; volume?: number; endingAgo?: number } = {}) {
  const endingAgo = over.endingAgo ?? 1;
  return Array.from({ length: count }, (_, i): MarketHistoryPoint => {
    const back = count - 1 - i + endingAgo;
    const average = i === count - 1 ? (over.latest ?? 100) : 100;
    return {
      date: utcDay(NOW - back * DAY_MS),
      average,
      highest: average,
      lowest: average,
      volume: over.volume ?? 300,
      orderCount: 1,
    };
  });
}

function order(price: number, ageHours: number, units = 10): FactOrder {
  return {
    price,
    volume_remain: units,
    issued: new Date(NOW - ageHours * HOUR_MS).toISOString(),
  };
}

const quiet = [order(100, 40), order(101, 50), order(102, 60)];

function facts(over: Partial<Parameters<typeof itemFacts>[0]> = {}) {
  return itemFacts({
    history: days(60),
    sellOrders: null,
    atStation: false,
    nowMs: NOW,
    ...over,
  });
}

describe('itemFacts price position', () => {
  it('reads a latest day at the median as usual', () => {
    expect(facts()).toEqual([{ kind: 'price', position: 'usual', pct: 0 }]);
  });

  it('flags a latest day 20% or more above the median', () => {
    expect(facts({ history: days(60, { latest: 125 }) })).toEqual([
      { kind: 'price', position: 'above', pct: 25 },
    ]);
  });

  it('flags a latest day 20% or more below the median', () => {
    expect(facts({ history: days(60, { latest: 75 }) })).toEqual([
      { kind: 'price', position: 'below', pct: -25 },
    ]);
  });

  it('drops the line when the latest traded day is stale', () => {
    expect(facts({ history: days(60, { endingAgo: 10 }) })).toEqual([]);
  });
});

describe('itemFacts thin history', () => {
  it('says only that trading is thin under 30 traded days of 90', () => {
    expect(
      facts({
        history: days(29, { latest: 500 }),
        sellOrders: [order(100, 1), order(101, 1), order(102, 1)],
        atStation: true,
      })
    ).toEqual([{ kind: 'thin', tradedDays: 29 }]);
  });

  it('counts an item with no trades at all as thin', () => {
    expect(facts({ history: [] })).toEqual([{ kind: 'thin', tradedDays: 0 }]);
  });

  it('is not thin at 30 traded days', () => {
    expect(facts({ history: days(30) })).toEqual([{ kind: 'price', position: 'usual', pct: 0 }]);
  });

  it('says nothing about history that has not loaded', () => {
    expect(facts({ history: null })).toEqual([]);
  });
});

describe('itemFacts price war', () => {
  const war = (sellOrders: FactOrder[]) =>
    facts({ history: null, sellOrders }).find((v) => v.kind === 'priceWar');

  it('counts the cheapest five sell orders changed in the last 6 hours', () => {
    expect(
      war([
        order(106, 1),
        order(100, 1),
        order(101, 2),
        order(102, 5),
        order(103, 30),
        order(104, 30),
      ])
    ).toEqual({ kind: 'priceWar', recent: 3, of: 5 });
  });

  it('stays silent when fewer than three of them changed', () => {
    expect(war([order(100, 1), order(101, 2), order(102, 30)])).toBeUndefined();
  });

  it('stays silent on quiet orders', () => {
    expect(war(quiet)).toBeUndefined();
  });
});

describe('itemFacts days of stock', () => {
  const stock = (over: Partial<Parameters<typeof itemFacts>[0]>) =>
    facts({ atStation: true, ...over }).find((v) => v.kind === 'daysOfStock');

  it('divides the units within 10% of the best sell by the 30 day sold per day', () => {
    expect(
      stock({ sellOrders: [order(100, 40, 200), order(110, 40, 100), order(111, 40, 9000)] })
    ).toEqual({ kind: 'daysOfStock', days: 1 });
  });

  it('is only read at a trade hub station', () => {
    expect(stock({ sellOrders: quiet, atStation: false })).toBeUndefined();
  });

  it('stays silent with no sell orders', () => {
    expect(stock({ sellOrders: [] })).toBeUndefined();
  });
});
