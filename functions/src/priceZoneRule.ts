import { median } from './median.js';
import { DAY_MS } from './timeConstants.js';

export const VS_MEDIAN_WINDOW_DAYS = 90;
export const VS_MEDIAN_MIN_TRADED_DAYS = 30;
export const VS_MEDIAN_MAX_LATEST_AGE_DAYS = 2;
export const PRICE_SPIKE_PCT = 20;

export interface ZoneHistoryPoint {
  date: string;
  average: number;
}

export type PricePosition = 'above' | 'below' | 'usual';

export interface ZoneReading {
  state: 'low' | 'high' | 'usual';
  pct: number;
}

const dayNumber = (date: string): number => Math.floor(Date.parse(`${date}T00:00:00Z`) / DAY_MS);

function tradedWindow<Point extends ZoneHistoryPoint>(
  points: readonly Point[],
  today: number
): Point[] {
  return points.filter((p) => {
    const day = dayNumber(p.date);
    return day < today && day >= today - VS_MEDIAN_WINDOW_DAYS;
  });
}

const latestOf = (window: readonly ZoneHistoryPoint[]): ZoneHistoryPoint =>
  window.reduce((best, p) => (p.date > best.date ? p : best));

export function tradedDaysInWindow(points: readonly ZoneHistoryPoint[], nowMs: number): number {
  return tradedWindow(points, Math.floor(nowMs / DAY_MS)).length;
}

export function latestTradedAverage(
  points: readonly ZoneHistoryPoint[],
  nowMs: number
): number | null {
  const window = tradedWindow(points, Math.floor(nowMs / DAY_MS));
  return window.length === 0 ? null : latestOf(window).average;
}

export function priceVsMedianPct(
  points: readonly ZoneHistoryPoint[],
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

export function pricePosition(pct: number): PricePosition {
  if (isPriceSpike(pct)) return 'above';
  return isPriceDrop(pct) ? 'below' : 'usual';
}

const STATE_BY_POSITION = { below: 'low', above: 'high', usual: 'usual' } as const;

export function readZone(points: readonly ZoneHistoryPoint[], nowMs: number): ZoneReading | null {
  const pct = priceVsMedianPct(points, nowMs);
  if (pct === null) return null;
  return { state: STATE_BY_POSITION[pricePosition(pct)], pct: Math.round(pct) };
}
