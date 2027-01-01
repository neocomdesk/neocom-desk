import { median } from '../math';
import type { MarketHistoryPoint } from './priceHistory';
import { DAY_MS } from '@/lib/age';

export const VS_MEDIAN_WINDOW_DAYS = 90;

export const VS_MEDIAN_MIN_TRADED_DAYS = 30;

export const VS_MEDIAN_MAX_LATEST_AGE_DAYS = 2;

export const PRICE_SPIKE_PCT = 20;

function dayNumber(date: string): number {
  return Math.floor(Date.parse(`${date}T00:00:00Z`) / DAY_MS);
}

function tradedWindow(points: readonly MarketHistoryPoint[], today: number): MarketHistoryPoint[] {
  return points.filter((p) => {
    const day = dayNumber(p.date);
    return day < today && day >= today - VS_MEDIAN_WINDOW_DAYS;
  });
}

export function tradedDaysInWindow(points: readonly MarketHistoryPoint[], nowMs: number): number {
  return tradedWindow(points, Math.floor(nowMs / DAY_MS)).length;
}

export function tradedRange(
  points: readonly MarketHistoryPoint[],
  nowMs: number
): { latest: number; low: number; high: number } | null {
  const window = tradedWindow(points, Math.floor(nowMs / DAY_MS));
  if (window.length === 0) return null;
  const averages = window.map((p) => p.average);
  return {
    latest: latestOf(window).average,
    low: Math.min(...averages),
    high: Math.max(...averages),
  };
}

function latestOf(window: readonly MarketHistoryPoint[]): MarketHistoryPoint {
  return window.reduce((best, p) => (p.date > best.date ? p : best));
}

export function priceVsMedianPct(
  points: readonly MarketHistoryPoint[],
  nowMs: number
): number | null {
  const today = Math.floor(nowMs / DAY_MS);
  const window = tradedWindow(points, today);
  if (window.length < VS_MEDIAN_MIN_TRADED_DAYS) return null;
  const latest = latestOf(window);
  if (today - dayNumber(latest.date) > VS_MEDIAN_MAX_LATEST_AGE_DAYS) return null;
  const typical = median(window.map((p) => p.average));
  if (!(typical > 0)) return null;
  return (latest.average / typical - 1) * 100;
}

export function isPriceSpike(pct: number | null): boolean {
  return pct !== null && Math.round(pct) >= PRICE_SPIKE_PCT;
}

export function isPriceDrop(pct: number | null): boolean {
  return pct !== null && Math.round(pct) <= -PRICE_SPIKE_PCT;
}

export type PricePosition = 'above' | 'below' | 'usual';

export function pricePosition(pct: number): PricePosition {
  if (isPriceSpike(pct)) return 'above';
  return isPriceDrop(pct) ? 'below' : 'usual';
}

export function isPriceFlagged(pct: number | null | undefined): pct is number {
  return pct != null && (isPriceSpike(pct) || isPriceDrop(pct));
}
