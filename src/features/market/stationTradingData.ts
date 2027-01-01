import { HUB_FILL_HUB_IDS, type HubFillWeek } from '../../../functions/src/hubFillRollup';
import { isFiniteNumber, isRecord } from '@/engine/guards';
import { PLEX_TYPE_ID } from '@/engine/contracts/contractOffers';
import type { AppraisalNetFees } from '@/engine/market/appraisal';
import { stationTradeRow, type StationTradeFigures } from '@/engine/market/stationTrade';
import { loadWithCache, GLOBAL_CACHE_CHARACTER_ID } from '@/esi/cache';
import { R2_SNAPSHOT_ORIGIN } from '@/features/contractSearch/r2OfferSnapshot';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { readPublicJson } from '@/lib/publicJson';
import { TRADE_HUBS, type TradeHub } from '@/market/hubs';
import type { MarketTypeEntry } from '@/sde/marketTypes';
import type { HaulingBooks } from './haulingBooks';

export type StationTradeHubId = (typeof HUB_FILL_HUB_IDS)[number];

export const STATION_TRADE_HUB_IDS: readonly StationTradeHubId[] = HUB_FILL_HUB_IDS;

export const STATION_TRADE_HUBS = TRADE_HUBS.filter(
  (hub): hub is TradeHub & { id: StationTradeHubId } =>
    STATION_TRADE_HUB_IDS.some((id) => id === hub.id)
);

const STALE_AFTER_MS = HOUR_MS;
const MAX_FILLS_AGE_MS = 5 * DAY_MS;

export interface HubFills {
  from: string;
  to: string;
  spanMinutes: number;
  types: ReadonlyMap<number, HubFillWeek>;
}

export interface StationTradeViewRow extends StationTradeFigures {
  typeId: number;
  name: string;
}

function isWeek(value: unknown): value is HubFillWeek {
  return Array.isArray(value) && value.length === 5 && value.every(isFiniteNumber);
}

export function parseHubFills(raw: unknown): HubFills | null {
  if (!isRecord(raw)) return null;
  const { from, to, spanMinutes, types } = raw;
  if (typeof from !== 'string' || typeof to !== 'string' || !isRecord(types)) return null;
  if (!isFiniteNumber(spanMinutes) || spanMinutes <= 0) return null;
  const byType = new Map<number, HubFillWeek>();
  for (const [typeId, week] of Object.entries(types)) {
    if (isWeek(week)) byType.set(Number(typeId), week);
  }
  return { from, to, spanMinutes, types: byType };
}

export function hubFillsAreCurrent(fills: HubFills, now: number): boolean {
  return now - (Date.parse(`${fills.to}T00:00:00Z`) + DAY_MS) < MAX_FILLS_AGE_MS;
}

export async function loadHubFills(stationId: number): Promise<HubFills | null> {
  try {
    const cached = await loadWithCache(
      GLOBAL_CACHE_CHARACTER_ID,
      `hubFillsR2:${stationId}`,
      () => readPublicJson(`${R2_SNAPSHOT_ORIGIN}/hub-fills/${stationId}.json`),
      { staleAfterMs: STALE_AFTER_MS, allowStaleServe: true }
    );
    const fills = parseHubFills(cached?.data);
    return fills && hubFillsAreCurrent(fills, Date.now()) ? fills : null;
  } catch (error) {
    console.warn('Hub fills load failed', stationId, error);
    return null;
  }
}

export function stationTradeRows(
  fills: HubFills,
  books: HaulingBooks,
  types: ReadonlyMap<number, MarketTypeEntry>,
  fees: AppraisalNetFees,
  itemBudget: number | null
): StationTradeViewRow[] {
  const rows: StationTradeViewRow[] = [];
  for (const [typeId, [sellUnits, sellIsk, buyUnits, buyIsk, reprices]] of fills.types) {
    const name = types.get(typeId)?.name;
    const book = books.types.get(typeId);
    if (typeId === PLEX_TYPE_ID || !name || !book) continue;
    const figures = stationTradeRow({
      bestSell: book.sell[0]?.price ?? null,
      bestBuy: book.buy[0]?.price ?? null,
      week: {
        spanMinutes: fills.spanMinutes,
        sellUnits,
        sellIsk,
        buyUnits,
        buyIsk,
        reprices,
      },
      fees,
      itemBudget,
    });
    if (figures) rows.push({ typeId, name, ...figures });
  }
  return rows;
}
