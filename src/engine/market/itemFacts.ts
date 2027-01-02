import { DAY_MS, HOUR_MS } from '@/lib/age';
import { utcDay } from '../localDay';
import { NEAR_BEST_BAND, soldPerDayEnding } from './daysOfStock';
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

export interface FactOrder {
  price: number;
  volume_remain: number;
  issued: string;
}

export type ItemFact =
  | { kind: 'thin'; tradedDays: number }
  | { kind: 'price'; position: PricePosition; pct: number }
  | { kind: 'priceWar'; recent: number; of: number }
  | { kind: 'daysOfStock'; days: number };

export interface ItemFactInput {
  history: readonly MarketHistoryPoint[] | null;
  sellOrders: readonly FactOrder[] | null;
  atStation: boolean;
  nowMs: number;
}

function priceFact(history: readonly MarketHistoryPoint[], nowMs: number): ItemFact | null {
  const pct = priceVsMedianPct(history, nowMs);
  if (pct === null) return null;
  return { kind: 'price', position: pricePosition(pct), pct: Math.round(pct) };
}

function priceWarFact(cheapestFirst: readonly FactOrder[], nowMs: number): ItemFact | null {
  const best = cheapestFirst.slice(0, PRICE_WAR_ORDERS);
  const since = nowMs - PRICE_WAR_HOURS * HOUR_MS;
  const recent = best.filter((o) => Date.parse(o.issued) >= since).length;
  return recent >= PRICE_WAR_MIN_RECENT ? { kind: 'priceWar', recent, of: best.length } : null;
}

function daysOfStockFact(
  cheapestFirst: readonly FactOrder[],
  history: readonly MarketHistoryPoint[],
  nowMs: number
): ItemFact | null {
  if (cheapestFirst.length === 0) return null;
  const limit = cheapestFirst[0].price * (1 + NEAR_BEST_BAND);
  const units = cheapestFirst.reduce(
    (sum, o) => (o.price <= limit ? sum + o.volume_remain : sum),
    0
  );
  const soldPerDay = soldPerDayEnding(history, utcDay(nowMs - DAY_MS));
  return soldPerDay > 0 ? { kind: 'daysOfStock', days: units / soldPerDay } : null;
}

export function itemFacts({ history, sellOrders, atStation, nowMs }: ItemFactInput): ItemFact[] {
  if (history !== null) {
    const tradedDays = tradedDaysInWindow(history, nowMs);
    if (tradedDays < VS_MEDIAN_MIN_TRADED_DAYS) return [{ kind: 'thin', tradedDays }];
  }
  const cheapestFirst = [...(sellOrders ?? [])].sort((a, b) => a.price - b.price);
  return [
    history && priceFact(history, nowMs),
    priceWarFact(cheapestFirst, nowMs),
    history && atStation ? daysOfStockFact(cheapestFirst, history, nowMs) : null,
  ].filter((fact): fact is ItemFact => fact !== null);
}
