import { describe, expect, it } from 'vitest';
import type { DscanTypeInfo } from './dscanRoles';
import {
  combatProbes,
  moreFact,
  pinFact,
  shipPlaces,
  tableRows,
  threatHulls,
} from './dscanThreats';
import type { DscanRow } from './parsePilotPaste';

const TYPES: Record<number, [string, number, number]> = {
  1: ['Sabre', 541, 6],
  2: ['Stiletto', 831, 6],
  3: ['Loki', 963, 6],
  4: ['Muninn', 358, 6],
  5: ['Apostle', 1538, 6],
  6: ['Guardian', 832, 6],
  7: ['Astrahus', 1657, 65],
  8: ['Rifter', 25, 6],
  9: ['Venture', 25, 6],
  10: ['Warrior II', 100, 18],
  11: ['Mobile Small Warp Disruptor', 361, 22],
  12: ['Capsule', 29, 6],
  30028: ['Combat Scanner Probe I', 479, 8],
  21094: ['Cynosural Field', 2020, 2],
  15: ['Widow', 898, 6],
};
const infoOf = (typeId: number): DscanTypeInfo | undefined => {
  const t = TYPES[typeId];
  return t === undefined ? undefined : { typeId, groupId: t[1], categoryId: t[2] };
};
const row = (typeId: number, km: number | null = null): DscanRow => ({
  typeId,
  name: '',
  typeName: TYPES[typeId][0],
  distanceKm: km,
});
const ASTERO = 830;

const GANG = [
  row(1, 18),
  row(2),
  row(3, 57),
  row(3, 42),
  row(4),
  row(4),
  row(4),
  row(5),
  row(6),
  row(6),
  row(7),
];

describe('threatHulls', () => {
  it('lists pin, bring-more and hurt hulls, on grid first, then by concern', () => {
    expect(threatHulls(GANG, infoOf, ASTERO)).toEqual([
      {
        typeId: 1,
        groupId: 541,
        concern: 'pin',
        count: 1,
        onGrid: 1,
        minKm: 18,
        maxKm: 18,
        unreadable: false,
      },
      {
        typeId: 3,
        groupId: 963,
        concern: 'hurt',
        count: 2,
        onGrid: 2,
        minKm: 42,
        maxKm: 57,
        unreadable: false,
      },
      {
        typeId: 2,
        groupId: 831,
        concern: 'pin',
        count: 1,
        onGrid: 0,
        minKm: null,
        maxKm: null,
        unreadable: false,
      },
      {
        typeId: 5,
        groupId: 1538,
        concern: 'more',
        count: 1,
        onGrid: 0,
        minKm: null,
        maxKm: null,
        unreadable: false,
      },
      {
        typeId: 4,
        groupId: 358,
        concern: 'hurt',
        count: 3,
        onGrid: 0,
        minKm: null,
        maxKm: null,
        unreadable: false,
      },
    ]);
  });

  it('counts a small ship as a threat only to a small hull', () => {
    expect(threatHulls([row(8, 5)], infoOf, ASTERO)).toHaveLength(1);
    expect(threatHulls([row(8, 5)], infoOf, 27)).toEqual([]);
    expect(threatHulls([row(8, 5)], infoOf, null)).toEqual([]);
  });

  it('calls a black ops a ship that can bring more', () => {
    expect(threatHulls([row(15)], infoOf, ASTERO)[0].concern).toBe('more');
  });
});

describe('pinFact', () => {
  it('names the nearest tackle on grid and lists the rest', () => {
    expect(pinFact([row(2), row(1, 18), row(2, 12)], infoOf)).toEqual({
      nearest: { typeId: 2, km: 12 },
      count: 3,
      others: [
        { typeId: 1, count: 1, km: 18 },
        { typeId: 2, count: 1, km: null },
      ],
    });
  });

  it('gives a count when no tackle is on grid, mobile disruptors included', () => {
    const fact = pinFact([row(2), row(2), row(11)], infoOf);
    expect(fact.nearest).toBeNull();
    expect(fact.count).toBe(3);
    expect(fact.others).toEqual([
      { typeId: 2, count: 2, km: null },
      { typeId: 11, count: 1, km: null },
    ]);
  });
});

describe('moreFact and combatProbes', () => {
  it('counts capitals, black ops and cynos', () => {
    expect(moreFact([row(5), row(15, 30), row(21094, 100), row(1)], infoOf)).toEqual({
      count: 3,
      items: [
        { typeId: 15, count: 1, km: 30 },
        { typeId: 21094, count: 1, km: 100 },
        { typeId: 5, count: 1, km: null },
      ],
    });
  });

  it('counts combat probes only', () => {
    expect(combatProbes([row(30028, 500), row(30028), row(1)])).toEqual({ count: 2, km: 500 });
  });
});

describe('shipPlaces', () => {
  it('splits ships by grid and scan, ordered pin, more, hurt, rest, with no drones or structures', () => {
    const { grid, scan } = shipPlaces([...GANG, row(10, 3), row(12, 1)], infoOf, ASTERO);
    expect(grid).toEqual([
      { typeId: 1, count: 1, minKm: 18, maxKm: 18 },
      { typeId: 3, count: 2, minKm: 42, maxKm: 57 },
    ]);
    expect(scan.map((s) => [s.typeId, s.count])).toEqual([
      [2, 1],
      [5, 1],
      [4, 3],
      [6, 2],
    ]);
  });
});

describe('tableRows', () => {
  it('keeps ships, drones and structures, one row per hull and place', () => {
    const rows = tableRows([row(3, 42), row(3), row(10, 3), row(10, 4), row(7), row(12)], infoOf);
    expect(rows.map((r) => [r.typeId, r.where, r.count])).toEqual([
      [3, 'on', 1],
      [10, 'on', 2],
      [3, 'off', 1],
      [7, 'off', 1],
    ]);
  });
});

describe('facts that must not depend on English type names', () => {
  const unnamed = (typeId: number, typeName: string, km: number | null = 5): DscanRow => ({
    typeId,
    name: '',
    typeName,
    distanceKm: km,
  });
  const none = () => undefined;

  it('counts combat probes by type id and never by name', () => {
    const rows = [30028, 30486, 85747].map((id) => unnamed(id, 'Боевой зонд'));
    expect(combatProbes(rows).count).toBe(3);
    expect(combatProbes([unnamed(999, 'Combat Scanner Probe I')]).count).toBe(0);
  });

  it('counts a cyno field of any kind by type id', () => {
    const rows = [21094, 28650, 52696].map((id) => unnamed(id, '诱导力场'));
    expect(moreFact(rows, none).count).toBe(3);
    expect(moreFact([unnamed(999, 'Cynosural Field')], none).count).toBe(0);
  });
});

describe('one hull partly on grid', () => {
  it('is two threat rows', () => {
    expect(threatHulls([row(1, 18), row(1)], infoOf, ASTERO)).toMatchObject([
      { typeId: 1, count: 1, onGrid: 1, minKm: 18 },
      { typeId: 1, count: 1, onGrid: 0, minKm: null },
    ]);
  });
});

describe('a distance in AU', () => {
  it('is on scan, not on your grid', () => {
    const far = [row(1, 2 * 149_597_870.7), row(7, 3 * 149_597_870.7)];
    expect(threatHulls(far, infoOf, ASTERO)[0].onGrid).toBe(0);
    expect(tableRows(far, infoOf).map((r) => r.where)).toEqual(['off', 'off']);
    expect(shipPlaces(far, infoOf, ASTERO).grid).toEqual([]);
  });
});
