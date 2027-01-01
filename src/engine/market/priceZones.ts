import type { MarketHistoryPoint } from './priceHistory';
import { pricePosition, priceVsMedianPct, tradedRange } from './priceVsMedian';

export const PRICE_ZONE_ITEM_LIMIT = 100;

export type PriceZone = 'low' | 'high';

export type PriceZoneState = PriceZone | 'usual';

export interface PriceZoneReading {
  state: PriceZoneState;
  price: number;
  pct: number;
  low: number;
  high: number;
}

const STATE_BY_POSITION = { below: 'low', above: 'high', usual: 'usual' } as const;

export function readPriceZone(
  points: readonly MarketHistoryPoint[],
  nowMs: number
): PriceZoneReading | null {
  const pct = priceVsMedianPct(points, nowMs);
  const range = tradedRange(points, nowMs);
  if (pct === null || range === null) return null;
  return {
    state: STATE_BY_POSITION[pricePosition(pct)],
    price: range.latest,
    pct: Math.round(pct),
    low: range.low,
    high: range.high,
  };
}

export function selectZoneTypes(
  pinned: readonly number[],
  owned: readonly { typeId: number; value: number }[],
  limit: number = PRICE_ZONE_ITEM_LIMIT
): { typeIds: number[]; total: number } {
  const byValue = [...owned].sort((a, b) => b.value - a.value).map((item) => item.typeId);
  const all = [...new Set([...pinned, ...byValue])];
  return { typeIds: all.slice(0, limit), total: all.length };
}

export interface PriceZoneEntry {
  typeId: number;
  name: string;
  regionId: number;
  state: PriceZoneState | null;
  pinned: boolean;
  owned: boolean;
  price: number | null;
  pct: number | null;
}

export interface PriceZoneSnapshot {
  entries: PriceZoneEntry[];
  nowMs: number;
}

export interface PriceZoneEnteredFire {
  eventId: 'priceZoneEntered';
  characterId: number;
  typeId: number;
  name: string;
  zone: PriceZone;
  price: number;
  pct: number;
}

export function actionableZone(
  state: PriceZoneState | null,
  pinned: boolean,
  held: boolean
): PriceZone | null {
  if (state === 'low' && pinned) return 'low';
  return state === 'high' && held ? 'high' : null;
}

export function carryUnread(
  prev: readonly PriceZoneEntry[],
  next: readonly PriceZoneEntry[]
): PriceZoneEntry[] {
  const before = new Map(prev.map((entry) => [entry.typeId, entry]));
  return next.map((entry) => {
    const previous = before.get(entry.typeId);
    if (entry.state !== null || previous === undefined || previous.regionId !== entry.regionId)
      return entry;
    return { ...previous, pinned: entry.pinned, owned: entry.owned };
  });
}

export function diffPriceZoneEntered(
  characterId: number,
  prev: PriceZoneSnapshot | undefined,
  next: PriceZoneSnapshot
): PriceZoneEnteredFire[] {
  if (!prev) return [];
  const before = new Map(prev.entries.map((entry) => [entry.typeId, entry]));
  return next.entries.flatMap((entry) => {
    const { typeId, name, regionId, state, price, pct } = entry;
    const zone = actionableZone(state, entry.pinned, entry.owned);
    if (zone === null || price === null || pct === null) return [];
    const earlier = before.get(typeId);
    if (!earlier || earlier.regionId !== regionId || earlier.state === null) return [];
    if (earlier.state === state) return [];
    return [{ eventId: 'priceZoneEntered' as const, characterId, typeId, name, zone, price, pct }];
  });
}
