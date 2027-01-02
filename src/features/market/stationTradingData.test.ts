import { describe, expect, it } from 'vitest';
import { ZERO_STANDINGS } from '@/engine/market/standings';
import type { MarketTypeEntry } from '@/sde/marketTypes';
import { DAY_MS } from '@/lib/age';
import { COMPARED_HUBS } from '@/market/hubs';
import type { HaulingBooks } from './haulingBooks';
import {
  hubFillsAreCurrent,
  parseHubFills,
  isThinHub,
  stationTradeRows,
} from './stationTradingData';

const raw = {
  stationId: 60003760,
  from: '2026-12-25',
  to: '2026-12-31',
  spanMinutes: 7 * 1440,
  types: {
    34: [70000, 70000 * 12, 70000, 70000 * 8, 14],
    44992: [70000, 700000, 70000, 490000, 1],
    35: [1, 2],
  },
};

const level = (price: number) => [{ price, units: 1, orders: 1 }];
const books: HaulingBooks = {
  asOf: 1,
  lastSyncedAt: 1,
  types: new Map([
    [34, { sell: level(12), buy: level(8) }],
    [44992, { sell: level(10), buy: level(7) }],
  ]),
};
const names = new Map(
  [34, 44992].map((typeId) => [typeId, { typeId, name: `T${typeId}` } as MarketTypeEntry])
);
const fees = { accountingLevel: 5, brokerRelationsLevel: 5, standing: ZERO_STANDINGS };

describe('stationTradeRows', () => {
  it('cautions at Rens and Hek only', () => {
    expect(COMPARED_HUBS.filter((hub) => isThinHub(hub.id)).map((hub) => hub.id)).toEqual([
      'rens',
      'hek',
    ]);
  });

  it('reads the published rollup and skips a malformed type', () => {
    const fills = parseHubFills(raw)!;
    expect([...fills.types.keys()]).toEqual([34, 44992]);
    expect(parseHubFills({ ...raw, spanMinutes: 0 })).toBeNull();
    expect(parseHubFills(null)).toBeNull();
  });

  it('drops a rollup older than five days', () => {
    const fills = parseHubFills(raw)!;
    const end = Date.parse('2027-01-01T00:00:00Z');
    expect(hubFillsAreCurrent(fills, end + DAY_MS)).toBe(true);
    expect(hubFillsAreCurrent(fills, end + 5 * DAY_MS)).toBe(false);
  });

  it('names each row, and leaves out PLEX, which trades on one market for all of New Eden', () => {
    const rows = stationTradeRows(parseHubFills(raw)!, books, names, fees, null);
    expect(rows.map((row) => [row.typeId, row.name])).toEqual([[34, 'T34']]);
  });
});
