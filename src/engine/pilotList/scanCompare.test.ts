import { describe, expect, it } from 'vitest';
import type { DscanRow } from './parsePilotPaste';
import {
  changeLabels,
  compareScans,
  parseStoredScan,
  previousFor,
  storedScanOf,
} from './scanCompare';

const row = (typeId: number, km: number | null = null, name = ''): DscanRow => ({
  typeId,
  name,
  typeName: '',
  distanceKm: km,
});

describe('compareScans', () => {
  it('sees a ship move from no distance onto the grid', () => {
    const changes = compareScans([row(2), row(1, 18)], [row(2, 12), row(1, 18)]);
    expect(changes.closing).toEqual([{ typeId: 2, reason: 'grid' }]);
    expect(changes.hulls.map((h) => [h.typeId, changeLabels(h)])).toEqual([[2, ['nowOnGrid']]]);
    expect(changes.unchanged).toBe(false);
  });

  it('counts a distance that fell by 20% or more, and not less', () => {
    expect(compareScans([row(1, 100)], [row(1, 80)]).closing).toEqual([
      { typeId: 1, reason: 'closer' },
    ]);
    expect(compareScans([row(1, 100)], [row(1, 81)]).closing).toEqual([]);
  });

  it('matches by unique ship name before counting', () => {
    const before = [row(1, 100, 'Alpha'), row(1, 10, 'Bravo')];
    const after = [row(1, 100, 'Bravo'), row(1, 100, 'Alpha')];
    expect(compareScans(before, after).closing).toEqual([]);
    expect(compareScans(before, [row(1, 10, 'Alpha'), row(1, 10, 'Bravo')]).closing).toEqual([
      { typeId: 1, reason: 'closer' },
    ]);
  });

  it('labels added and fewer hulls, and lists hulls gone', () => {
    const changes = compareScans([row(1), row(1), row(1), row(3)], [row(1), row(1), row(2)]);
    expect(changes.hulls).toMatchObject([
      { typeId: 1, added: 0, fewer: 1, after: 2 },
      { typeId: 2, added: 1, fewer: 0, after: 1 },
      { typeId: 3, added: 0, fewer: 1, after: 0 },
    ]);
    expect(changes.hulls.map(changeLabels)).toEqual([['fewer'], ['added'], ['gone']]);
  });

  it('reports no change for an identical scan', () => {
    const scan = [row(1, 5), row(2)];
    expect(compareScans(scan, scan)).toEqual({ hulls: [], closing: [], unchanged: true });
  });
});

describe('stored scans', () => {
  it('round-trips the versioned shape', () => {
    const stored = storedScanOf([row(1, 5, 'x')], 1000, 30002537);
    expect(parseStoredScan(JSON.parse(JSON.stringify(stored)))).toEqual(stored);
  });

  it('reads an old or broken value as no earlier scan', () => {
    expect(parseStoredScan([{ typeId: 1, count: 2 }])).toBeNull();
    expect(parseStoredScan({ v: 2, at: 1, systemId: null, rows: [{ typeId: 'x' }] })).toBeNull();
    expect(parseStoredScan(undefined)).toBeNull();
    expect(parseStoredScan('nonsense')).toBeNull();
  });

  it('compares only within the same known system, or both unknown', () => {
    const stored = storedScanOf([row(1)], 1, 5);
    expect(previousFor(stored, 5)).toBe(stored);
    expect(previousFor(stored, 6)).toBeNull();
    expect(previousFor(stored, null)).toBeNull();
    expect(previousFor(storedScanOf([], 1, null), null)).not.toBeNull();
  });
});

describe('changes that must not be lost or invented', () => {
  it('does not call 0 m to 0 m closing', () => {
    expect(compareScans([row(1, 0)], [row(1, 0)]).closing).toEqual([]);
  });

  it('counts a new ship with a distance as now on grid', () => {
    const changes = compareScans([], [row(1, 10)]);
    expect(changes.closing).toEqual([{ typeId: 1, reason: 'grid' }]);
    expect(changes.hulls.map(changeLabels)).toEqual([['nowOnGrid']]);
  });

  it('keeps Added when the same hull also landed on grid', () => {
    const changes = compareScans([row(1)], [row(1, 10), row(1)]);
    expect(changes.hulls.map(changeLabels)).toEqual([['nowOnGrid', 'added']]);
  });

  it('reports a ship that lost its distance without calling it gone', () => {
    const changes = compareScans([row(1, 10)], [row(1)]);
    expect(changes.hulls.map(changeLabels)).toEqual([['noDistance']]);
    expect(changes.unchanged).toBe(false);
  });

  it('tracks hulls that never count as closing', () => {
    const changes = compareScans([], [row(30028, 10)], {
      counted: () => true,
      closes: () => false,
    });
    expect(changes.unchanged).toBe(false);
    expect(changes.closing).toEqual([]);
  });

  it('never reads an unreadable distance as now on grid', () => {
    const unread = { ...row(1), unreadable: true as const };
    expect(compareScans([unread], [row(1, 10)]).closing).toEqual([]);
    expect(compareScans([row(1, 10)], [unread]).hulls).toEqual([]);
  });
});

describe('distances in AU', () => {
  const AU = 149_597_870.7;

  it('calls new probes 2 AU away added, not on your grid', () => {
    const [change] = compareScans([], [row(30486, 2.1 * AU), row(30486, 2.4 * AU)]).hulls;
    expect(changeLabels(change)).toEqual(['added']);
    expect(change.nowOnGrid).toBe(0);
  });

  it('sees a ship come from AU away onto the grid', () => {
    expect(compareScans([row(1, 2 * AU)], [row(1, 18)]).closing).toEqual([
      { typeId: 1, reason: 'grid' },
    ]);
  });
});
