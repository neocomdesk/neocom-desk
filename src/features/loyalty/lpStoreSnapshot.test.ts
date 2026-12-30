import { describe, expect, it } from 'vitest';
import {
  nearestStation,
  groupByProduct,
  offersRequiring,
  parseLpStoreSnapshot,
  type LpSnapshotStore,
} from './lpStoreSnapshot';

const ROW = { corporationId: 1000001, systemIds: [30000142], offers: [[1, 2, 3, 4, 5, []]] };

describe('parseLpStoreSnapshot', () => {
  it('accepts the object the writer produces', () => {
    expect(parseLpStoreSnapshot({ lastSyncedAt: 100, rows: [ROW] })).toEqual({
      lastSyncedAt: 100,
      rows: [ROW],
    });
  });

  it.each([
    ['not an object', 'nope'],
    ['no stamp', { rows: [ROW] }],
    ['a zero stamp', { lastSyncedAt: 0, rows: [ROW] }],
    ['rows that are not a list', { lastSyncedAt: 1, rows: {} }],
    ['a row without offers', { lastSyncedAt: 1, rows: [{ corporationId: 1, systemIds: [] }] }],
    ['a row without a corporation', { lastSyncedAt: 1, rows: [{ systemIds: [], offers: [] }] }],
  ])('rejects %s', (_label, raw) => {
    expect(parseLpStoreSnapshot(raw)).toBeNull();
  });
});

const JUMPS = new Map<number, number>([
  [30000001, 0],
  [30000002, 3],
  [30000003, 7],
]);

describe('nearestStation', () => {
  it('picks the station system with the fewest jumps', () => {
    expect(nearestStation([30000003, 30000002], JUMPS)).toEqual({ systemId: 30000002, jumps: 3 });
  });

  it('skips unreachable systems and gives null when none is reachable', () => {
    expect(nearestStation([30000004, 30000003], JUMPS)).toEqual({ systemId: 30000003, jumps: 7 });
    expect(nearestStation([30000004], JUMPS)).toBeNull();
  });

  it('gives null without a distance map (no Current System yet)', () => {
    expect(nearestStation([30000001], null)).toBeNull();
  });
});

describe('offersRequiring', () => {
  it('lists every offer that takes the item, with what it pays out and how many it takes', () => {
    const rows = [
      {
        corporationId: 1,
        systemIds: [],
        offers: [
          [10, 500, 1, 0, 100, [[99, 3]]],
          [11, 501, 1, 0, 100, [[98, 1]]],
        ],
      },
      { corporationId: 2, systemIds: [], offers: [[12, 502, 1, 0, 100, [[99, 7]]]] },
    ] satisfies LpSnapshotStore[];

    expect(offersRequiring(rows, 99)).toEqual([
      { corporationId: 1, offerId: 10, productTypeId: 500, quantity: 3 },
      { corporationId: 2, offerId: 12, productTypeId: 502, quantity: 7 },
    ]);
  });
});

describe('groupByProduct', () => {
  it('lists each corporation once under the payout and quantity it shares', () => {
    const use = { productTypeId: 500, quantity: 3 };
    expect(
      groupByProduct([
        { ...use, corporationId: 1, offerId: 10 },
        { ...use, corporationId: 1, offerId: 11 },
        { ...use, corporationId: 2, offerId: 12 },
        { ...use, quantity: 4, corporationId: 2, offerId: 13 },
      ])
    ).toEqual([
      {
        ...use,
        stores: [
          { corporationId: 1, offerId: 10 },
          { corporationId: 2, offerId: 12 },
        ],
      },
      { ...use, quantity: 4, stores: [{ corporationId: 2, offerId: 13 }] },
    ]);
  });
});
