import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/db';
import { storedScanOf } from '@/engine/pilotList/scanCompare';
import { swapLastLocal, swapLastScan } from './scanHistory';

const rows = [{ typeId: 1, name: 'a', typeName: 'x', distanceKm: null }];

describe('scan history', () => {
  beforeEach(async () => {
    await db.settings.clear();
  });

  it('hands back the scan before this one and stores this one', async () => {
    expect(await swapLastScan(storedScanOf(rows, 1, 5))).toBeNull();
    expect(await swapLastScan(storedScanOf([], 2, 5))).toEqual(storedScanOf(rows, 1, 5));
    expect((await db.settings.get('dscan.lastScan'))?.value).toEqual(storedScanOf([], 2, 5));
  });

  it('treats an old stored value, or another system, as no earlier scan', async () => {
    await db.settings.put({ key: 'dscan.lastScan', value: [{ typeId: 1, count: 2 }] });
    expect(await swapLastScan(storedScanOf(rows, 1, 5))).toBeNull();
    expect(await swapLastScan(storedScanOf(rows, 2, 6))).toBeNull();
  });

  it('keeps the Local comparison base when the same names are pasted again', async () => {
    expect(await swapLastLocal(['A', 'B'])).toBeNull();
    expect(await swapLastLocal(['A', 'B'])).toEqual(['A', 'B']);
    expect(await swapLastLocal(['A', 'C'])).toEqual(['A', 'B']);
    expect((await db.settings.get('local.lastPaste'))?.value).toEqual(['A', 'C']);
  });
});
