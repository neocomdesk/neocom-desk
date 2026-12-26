import { describe, expect, it } from 'vitest';
import type { KillRecord } from './killActivity';
import {
  dangerousFact,
  hullSightings,
  isFolded,
  leftNames,
  localOrgs,
  sharedOrgName,
  type ReportPilot,
} from './localReport';

const kill = (timeMs: number, ship: number, extra: Partial<KillRecord> = {}): KillRecord => ({
  timeMs,
  space: 'lowsec',
  systemId: 1,
  victimShipTypeId: null,
  ownShipTypeId: ship,
  ...extra,
});
const pilot = (name: string, over: Partial<ReportPilot> = {}): ReportPilot => ({
  name,
  threat: 'low',
  checked: true,
  pending: false,
  corporationId: 1,
  corporationName: 'Red Tally',
  allianceId: null,
  allianceName: null,
  lastKillMs: null,
  kills: [],
  byDay: false,
  ...over,
});

describe('dangerousFact', () => {
  it('counts dangerous pilots, their last kill and the new ones', () => {
    const fact = dangerousFact(
      [
        pilot('a', { threat: 'dangerous', lastKillMs: 10 }),
        pilot('b', { threat: 'dangerous', lastKillMs: 30 }),
        pilot('c', { lastKillMs: 99 }),
      ],
      new Set(['b', 'c'])
    );
    expect(fact).toMatchObject({ dangerous: 2, total: 3, checked: 3, lastKillMs: 30 });
    expect(fact.newNames).toEqual(['b']);
    expect(fact.pending).toBe(false);
  });

  it('falls back to the newest kill of anyone when none is dangerous', () => {
    expect(dangerousFact([pilot('a', { lastKillMs: 5 })], null).lastKillMs).toBe(5);
  });

  it('says how many were checked, and waits for pilots still loading', () => {
    const fact = dangerousFact(
      [pilot('a'), pilot('b', { checked: false, threat: null }), pilot('c', { pending: true })],
      null
    );
    expect(fact).toMatchObject({ total: 3, checked: 2, pending: true });
  });
});

describe('sharedOrgName', () => {
  it('names a corporation every dangerous pilot shares, else an alliance', () => {
    expect(sharedOrgName([pilot('a'), pilot('b')])).toBe('Red Tally');
    const other = pilot('b', { corporationId: 2, corporationName: 'Other' });
    expect(sharedOrgName([pilot('a'), other])).toBeNull();
    expect(
      sharedOrgName([
        pilot('a', { allianceId: 7, allianceName: 'Big' }),
        { ...other, allianceId: 7, allianceName: 'Big' },
      ])
    ).toBe('Big');
    expect(sharedOrgName([])).toBeNull();
  });
});

describe('localOrgs', () => {
  it('puts dangerous corporations first and sums the rest past four as Others', () => {
    const corp = (id: number, n: number, threat: ReportPilot['threat'] = 'low') =>
      Array.from({ length: n }, (_, i) =>
        pilot(`${id}-${i}`, { corporationId: id, corporationName: `C${id}`, threat })
      );
    const result = localOrgs([
      ...corp(1, 6),
      ...corp(2, 5),
      ...corp(3, 4),
      ...corp(4, 3),
      ...corp(5, 2),
      ...corp(6, 1, 'dangerous'),
    ]);
    expect(result.orgs.map((o) => [o.id, o.count, o.dangerous])).toEqual([
      [6, 1, 1],
      [1, 6, 0],
      [2, 5, 0],
      [3, 4, 0],
    ]);
    expect(result.others).toEqual({ count: 5, dangerous: 0, unknown: 0 });
    expect(result.corporations).toBe(6);
  });
});

describe('isFolded', () => {
  it('folds Low and Quiet only', () => {
    expect(['dangerous', 'active', 'low', 'inactive'].map((l) => isFolded(l as never))).toEqual([
      false,
      false,
      true,
      true,
    ]);
    expect(isFolded(null)).toBe(false);
    expect(isFolded('pending')).toBe(false);
  });
});

describe('leftNames', () => {
  it('lists names that were in the earlier paste only', () => {
    expect(leftNames(['a', 'B'], ['A', 'c'])).toEqual(['c']);
  });
});

describe('hullSightings', () => {
  it('gives each pilot their newest recent kill in the hull, newest first, three at most', () => {
    const now = 100 * 86_400_000;
    const flown = (name: string, ago: number, id?: number) =>
      pilot(name, {
        kills: [
          kill(now - ago, 5, id === undefined ? {} : { killmailId: id, hash: 'h' }),
          kill(now - ago - 1, 5),
        ],
      });
    const result = hullSightings(
      [
        flown('a', 30, 1),
        flown('b', 10),
        flown('c', 20),
        flown('d', 40),
        flown('old', 40 * 86_400_000),
        pilot('none'),
      ],
      5,
      now
    );
    expect(result.sightings.map((s) => [s.name, s.killmailId])).toEqual([
      ['b', undefined],
      ['c', undefined],
      ['a', 1],
    ]);
    expect(result.more).toBe(1);
  });
});
