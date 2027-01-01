import { DAY_MS } from '@/lib/age';
import { rangeWindow, type DateWindow } from './priceHistoryWindow';
import { median } from '../math';
import { shiftUtcDate, utcDay } from '../localDay';

export interface MarketHistoryPoint {
  date: string;
  average: number;
  highest: number;
  lowest: number;
  volume: number;
  orderCount: number;
}

export function sortPriceHistory(points: readonly MarketHistoryPoint[]): MarketHistoryPoint[] {
  return [...points].sort((a, b) => a.date.localeCompare(b.date));
}

export type PriceHistoryRange = '7d' | '30d' | '90d' | '1y' | 'all';

export const PRICE_HISTORY_RANGES: readonly PriceHistoryRange[] = ['7d', '30d', '90d', '1y', 'all'];

export function filterPriceHistoryRange<T extends { date: string }>(
  points: readonly T[],
  range: PriceHistoryRange,
  now: Date
): T[] {
  const { from } = rangeWindow(range, '', now);
  return points.filter((p) => p.date >= from);
}

export function daysPriceReached(
  points: readonly MarketHistoryPoint[],
  price: number,
  isBuyOrder: boolean,
  now: Date
): number | null {
  if (points.length === 0) return null;
  const today = utcDay(now.getTime());
  return filterPriceHistoryRange(points, '30d', now).filter(
    (p) => p.date < today && (isBuyOrder ? p.lowest <= price : p.highest >= price)
  ).length;
}

export interface PriceHistorySummary {
  hi: number;
  lo: number;
  median: number;
  totalVolume: number;
  meanOrderCount: number;
}

export function orderCountWindowDays(
  { from, to }: DateWindow,
  firstDate: string,
  now: Date
): number {
  const day = (date: string) => Date.parse(`${date}T00:00:00Z`);
  const yesterday = shiftUtcDate(utcDay(now.getTime()), -1);
  const first = firstDate > from ? firstDate : from;
  const last = to < yesterday ? to : yesterday;
  const days = Math.round((day(last) - day(first)) / DAY_MS) + 1;
  return Number.isFinite(days) ? Math.max(1, days) : 1;
}

export function summarizePriceHistory(
  points: readonly MarketHistoryPoint[],
  windowDays: number
): PriceHistorySummary | null {
  if (points.length === 0) return null;
  const medianDay = median(points.map((p) => p.average));
  let totalVolume = 0;
  let totalOrderCount = 0;
  let hi = -Infinity;
  let lo = Infinity;
  for (const p of points) {
    totalVolume += p.volume;
    totalOrderCount += p.orderCount;
    hi = Math.max(hi, p.highest);
    lo = Math.min(lo, p.lowest);
  }
  return {
    hi,
    lo,
    median: medianDay,
    totalVolume,
    meanOrderCount: totalOrderCount / Math.max(1, windowDays),
  };
}

export interface MovingAveragePoint {
  date: string;
  average: number;
}

export function movingAverage(
  points: readonly MovingAveragePoint[],
  windowDays: number
): MovingAveragePoint[] {
  if (windowDays <= 0) return [];
  const result: MovingAveragePoint[] = [];
  for (let i = windowDays - 1; i < points.length; i++) {
    let sum = 0;
    for (let j = i - windowDays + 1; j <= i; j++) sum += points[j].average;
    result.push({ date: points[i].date, average: sum / windowDays });
  }
  return result;
}
