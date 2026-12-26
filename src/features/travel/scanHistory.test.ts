import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/db';
import { storedLocalOf } from '@/engine/pilotList/localDiff';
import { storedScanOf } from '@/engine/pilotList/scanCompare';
import { retagLastLocal, swapLastLocal, swapLastScan } from './scanHistory';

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

  it('treats an old stored scan as no earlier scan, and keeps the system of the one it has', async () => {
    await db.settings.put({ key: 'dscan.lastScan', value: [{ typeId: 1, count: 2 }] });
    expect(await swapLastScan(storedScanOf(rows, 1, 5))).toBeNull();
    expect((await swapLastScan(storedScanOf(rows, 2, 6)))?.systemId).toBe(5);
  });

  it('keeps the Local comparison base when the same names are pasted again', async () => {
    const paste = (names: string[], at: number) => swapLastLocal(storedLocalOf(names, at, null));
    expect(await paste(['A', 'B'], 1)).toBeNull();
    expect((await paste(['A', 'B'], 2))?.names).toEqual(['A', 'B']);
    expect((await paste(['A', 'C'], 3))?.names).toEqual(['A', 'B']);
    expect((await db.settings.get('local.lastPaste'))?.value).toEqual(
      storedLocalOf(['A', 'C'], 3, null)
    );
  });

  it('rewrites the system of the stored Local, only if it is still that one', async () => {
    await swapLastLocal(storedLocalOf(['A'], 7, 1));
    await retagLastLocal(6, 2);
    expect((await db.settings.get('local.lastPaste'))?.value).toMatchObject({ systemId: 1 });
    await retagLastLocal(7, 2);
    expect((await db.settings.get('local.lastPaste'))?.value).toMatchObject({ systemId: 2 });
  });
});
