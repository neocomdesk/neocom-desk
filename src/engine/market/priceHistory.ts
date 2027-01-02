import { filterDateWindow, rangeWindow, type DateWindow } from './priceHistoryWindow';
import { median } from '../math';
import { shiftUtcDate, utcDay, utcDaysBetween } from '../localDay';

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

export function daysPriceReached(
  points: readonly MarketHistoryPoint[],
  price: number,
  isBuyOrder: boolean,
  now: Date
): number | null {
  if (points.length === 0) return null;
  const today = utcDay(now.getTime());
  return filterDateWindow(points, rangeWindow('30d', '', now)).filter(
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
  const yesterday = shiftUtcDate(utcDay(now.getTime()), -1);
  const first = firstDate > from ? firstDate : from;
  const last = to < yesterday ? to : yesterday;
  const days = utcDaysBetween(first, last) + 1;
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
