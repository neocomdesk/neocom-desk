import { describe, expect, it } from 'vitest';
import { DAY_MS } from '@/lib/age';
import { utcDay } from '../localDay';
import {
  carryUnread,
  diffPriceZoneEntered,
  readPriceZone,
  selectZoneTypes,
  type PriceZoneEntry,
} from './priceZones';

const NOW = Date.UTC(2026, 0, 100, 12);

function days(count: number, latest: number) {
  return Array.from({ length: count }, (_, i) => {
    const average = i === count - 1 ? latest : 100;
    return {
      date: utcDay(NOW - (count - i) * DAY_MS),
      average,
      highest: average,
      lowest: average,
      volume: 1,
      orderCount: 1,
    };
  });
}

const entry = (over: Partial<PriceZoneEntry> = {}): PriceZoneEntry => ({
  typeId: 34,
  name: 'Tritanium',
  regionId: 1,
  state: 'low',
  pinned: true,
  owned: false,
  price: 70,
  pct: -30,
  ...over,
});

const diff = (prev: PriceZoneEntry[] | null, next: PriceZoneEntry[]) =>
  diffPriceZoneEntered(7, prev === null ? undefined : { entries: prev, nowMs: 0 }, {
    entries: next,
    nowMs: 1,
  });

describe('readPriceZone', () => {
  it.each([
    [70, 'low'],
    [130, 'high'],
    [105, 'usual'],
  ])('reads a latest average of %d as %s', (latest, state) => {
    expect(readPriceZone(days(40, latest), NOW)).toMatchObject({
      state,
      price: latest,
      low: Math.min(100, latest),
      high: Math.max(100, latest),
    });
  });

  it('reads nothing from under 30 traded days', () => {
    expect(readPriceZone(days(29, 70), NOW)).toBeNull();
  });
});

describe('selectZoneTypes', () => {
  it('takes pinned items first, then the most valuable held ones, up to the cap', () => {
    const owned = [
      { typeId: 1, value: 5 },
      { typeId: 2, value: 50 },
      { typeId: 3, value: 20 },
      { typeId: 9, value: 1 },
    ];
    expect(selectZoneTypes([9], owned, 3)).toEqual({ typeIds: [9, 2, 3], total: 4 });
  });
});

describe('diffPriceZoneEntered', () => {
  it('fires once when a pinned item moves into the low zone', () => {
    expect(diff([entry({ state: 'usual' })], [entry()])).toEqual([
      {
        eventId: 'priceZoneEntered',
        characterId: 7,
        typeId: 34,
        name: 'Tritanium',
        zone: 'low',
        price: 70,
        pct: -30,
      },
    ]);
    expect(diff([entry()], [entry()])).toEqual([]);
  });

  it('fires for a held item moving into the high zone', () => {
    const held = { pinned: false, owned: true };
    expect(
      diff([entry({ ...held, state: 'usual' })], [entry({ ...held, state: 'high', pct: 30 })])
    ).toMatchObject([{ zone: 'high' }]);
  });

  it('stays quiet on the side the pilot cannot act on', () => {
    expect(diff([entry({ state: 'usual' })], [entry({ state: 'high' })])).toEqual([]);
    const held = { pinned: false, owned: true };
    expect(diff([entry({ ...held, state: 'usual' })], [entry(held)])).toEqual([]);
  });

  it('stays quiet with no earlier reading, and after the market changes', () => {
    expect(diff(null, [entry()])).toEqual([]);
    expect(diff([], [entry()])).toEqual([]);
    expect(diff([entry({ state: 'usual', regionId: 2 })], [entry()])).toEqual([]);
  });
});

describe('carryUnread', () => {
  it('keeps the earlier reading of an item this pass could not read', () => {
    const unread = entry({ state: null, price: null, pct: null });
    expect(carryUnread([entry()], [unread])).toEqual([entry()]);
    expect(carryUnread([], [unread])).toEqual([unread]);
  });
});
