import { DAY_MS, HOUR_MS } from '@/lib/age';
import { utcDay } from '../localDay';
import { daysOfStock, NEAR_BEST_BAND } from './daysOfStock';
import type { MarketHistoryPoint } from './priceHistory';
import {
  pricePosition,
  priceVsMedianPct,
  tradedDaysInWindow,
  VS_MEDIAN_MIN_TRADED_DAYS,
  type PricePosition,
} from './priceVsMedian';

export const PRICE_WAR_ORDERS = 5;

export const PRICE_WAR_MIN_RECENT = 3;

export const PRICE_WAR_HOURS = 6;

export interface VerdictOrder {
  price: number;
  volume_remain: number;
  issued: string;
}

export type ItemVerdict =
  | { kind: 'thin'; tradedDays: number }
  | { kind: 'price'; position: PricePosition; pct: number }
  | { kind: 'priceWar'; recent: number; of: number }
  | { kind: 'daysOfStock'; days: number };

export interface ItemVerdictInput {
  history: readonly MarketHistoryPoint[] | null;
  sellOrders: readonly VerdictOrder[] | null;
  atStation: boolean;
  nowMs: number;
}

function priceVerdict(history: readonly MarketHistoryPoint[], nowMs: number): ItemVerdict | null {
  const pct = priceVsMedianPct(history, nowMs);
  if (pct === null) return null;
  return { kind: 'price', position: pricePosition(pct), pct: Math.round(pct) };
}

function priceWarVerdict(
  cheapestFirst: readonly VerdictOrder[],
  nowMs: number
): ItemVerdict | null {
  const best = cheapestFirst.slice(0, PRICE_WAR_ORDERS);
  const since = nowMs - PRICE_WAR_HOURS * HOUR_MS;
  const recent = best.filter((o) => Date.parse(o.issued) >= since).length;
  return recent >= PRICE_WAR_MIN_RECENT ? { kind: 'priceWar', recent, of: best.length } : null;
}

function daysOfStockVerdict(
  cheapestFirst: readonly VerdictOrder[],
  history: readonly MarketHistoryPoint[],
  nowMs: number
): ItemVerdict | null {
  if (cheapestFirst.length === 0) return null;
  const limit = cheapestFirst[0].price * (1 + NEAR_BEST_BAND);
  const units = cheapestFirst.reduce(
    (sum, o) => (o.price <= limit ? sum + o.volume_remain : sum),
    0
  );
  const [point] = daysOfStock([{ date: utcDay(nowMs - DAY_MS), units }], history);
  return point ? { kind: 'daysOfStock', days: point.days } : null;
}

export function itemVerdicts({
  history,
  sellOrders,
  atStation,
  nowMs,
}: ItemVerdictInput): ItemVerdict[] {
  if (history !== null) {
    const tradedDays = tradedDaysInWindow(history, nowMs);
    if (tradedDays < VS_MEDIAN_MIN_TRADED_DAYS) return [{ kind: 'thin', tradedDays }];
  }
  const cheapestFirst = [...(sellOrders ?? [])].sort((a, b) => a.price - b.price);
  return [
    history && priceVerdict(history, nowMs),
    priceWarVerdict(cheapestFirst, nowMs),
    history && atStation ? daysOfStockVerdict(cheapestFirst, history, nowMs) : null,
  ].filter((verdict): verdict is ItemVerdict => verdict !== null);
}
