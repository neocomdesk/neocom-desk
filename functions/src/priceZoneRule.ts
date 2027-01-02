import { DAY_MS } from './timeConstants.js';

const WINDOW_DAYS = 90;
const MIN_TRADED_DAYS = 30;
const MAX_LATEST_AGE_DAYS = 2;
const ZONE_PCT = 20;

export interface ZoneHistoryPoint {
  date: string;
  average: number;
}

export interface ZoneReading {
  state: 'low' | 'high' | 'usual';
  pct: number;
}

const dayNumber = (date: string): number => Math.floor(Date.parse(`${date}T00:00:00Z`) / DAY_MS);

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

export function readZone(points: readonly ZoneHistoryPoint[], nowMs: number): ZoneReading | null {
  const today = Math.floor(nowMs / DAY_MS);
  const window = points.filter((p) => {
    const day = dayNumber(p.date);
    return day < today && day >= today - WINDOW_DAYS;
  });
  if (window.length < MIN_TRADED_DAYS) return null;
  const latest = window.reduce((best, p) => (p.date > best.date ? p : best));
  if (today - dayNumber(latest.date) > MAX_LATEST_AGE_DAYS) return null;
  const typical = median(window.map((p) => p.average));
  if (!(typical > 0)) return null;
  const pct = Math.round((latest.average / typical - 1) * 100);
  return { state: pct >= ZONE_PCT ? 'high' : pct <= -ZONE_PCT ? 'low' : 'usual', pct };
}
