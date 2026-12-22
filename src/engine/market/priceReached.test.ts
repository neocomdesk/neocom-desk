import { describe, expect, it } from 'vitest';
import { daysPriceReached, type MarketHistoryPoint } from './priceHistory';

const now = new Date('2026-12-22T12:00:00Z');

function day(date: string, lowest: number, highest: number): MarketHistoryPoint {
  return { date, lowest, highest, average: lowest, volume: 1, orderCount: 1 };
}

const points = [
  day('2026-11-01', 1, 999),
  day('2026-12-19', 90, 99),
  day('2026-12-20', 95, 100),
  day('2026-12-21', 101, 110),
];

describe('daysPriceReached', () => {
  it('counts sell days whose highest trade reached the price', () => {
    expect(daysPriceReached(points, 100, false, now)).toBe(2);
  });

  it('counts buy days whose lowest trade reached the price', () => {
    expect(daysPriceReached(points, 95, true, now)).toBe(2);
  });

  it('treats missing days as not reached', () => {
    expect(daysPriceReached([day('2026-11-01', 1, 999)], 100, false, now)).toBe(0);
  });

  it('is unknown with no history', () => {
    expect(daysPriceReached([], 100, false, now)).toBeNull();
  });
});
