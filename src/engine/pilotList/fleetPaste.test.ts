import { describe, expect, it } from 'vitest';
import {
  missingFromTree,
  parseFleetPaste,
  splitFleetShips,
  withoutFleetNames,
  withoutRows,
} from './fleetPaste';
import type { DscanRow } from './parsePilotPaste';

const SHIPS = new Map([
  ['tengu', 29984],
  ['sabre', 22456],
]);
const shipId = (name: string) => SHIPS.get(name.toLowerCase()) ?? null;

describe('parseFleetPaste', () => {
  it('reads a copied fleet window: name, system, ship type, then more columns', () => {
    const text = [
      'Kestrel Vane\tAmamake\tTengu\tStrategic Cruiser\tFleet Commander\t5 - 5 - 5\t',
      'Ilsa Morrow\tAmamake\tSabre\tInterdictor\tSquad Member\t0 - 0 - 0\tWing 1 / Squad 1',
    ].join('\n');
    expect(parseFleetPaste(text, shipId)).toEqual([
      { name: 'Kestrel Vane', system: 'Amamake', shipTypeId: 29984 },
      { name: 'Ilsa Morrow', system: 'Amamake', shipTypeId: 22456 },
    ]);
  });

  it("keeps a docked member's name but gives it no system, so no ship in space is taken for it", () => {
    const text =
      'Vex Harrow\tAmamake (Docked)\tSabre*\tInterdictor*\tFleet Commander (Boss)\t5 - 5 - 5\t';
    expect(parseFleetPaste(text, shipId)).toEqual([
      { name: 'Vex Harrow', system: null, shipTypeId: 22456 },
    ]);
  });

  it('reads no pilots from a D-Scan pasted by mistake', () => {
    expect(parseFleetPaste('22456\tLast Word\tSabre\t18 km', shipId)).toEqual([]);
  });

  it('reads plain names, without repeats, skipping lines that are not names', () => {
    expect(parseFleetPaste('Vex Harrowgate\n\nvex harrowgate\n!!!\nMira', shipId)).toEqual([
      { name: 'Vex Harrowgate', system: null, shipTypeId: null },
      { name: 'Mira', system: null, shipTypeId: null },
    ]);
  });
});

describe('the fleet window tree', () => {
  const named = (name: string) => ({ name, system: null, shipTypeId: null });

  it('reads the names of a copied tree and counts the pilots in closed squads', () => {
    const text = '-Fleet (2)\n Vex Harrow\n    -Wing 1 (1)\n     (no commander)';
    const members = parseFleetPaste(text, shipId);
    expect(members).toEqual([named('Vex Harrow')]);
    expect(missingFromTree(text, members)).toBe(1);
  });

  it('misses nobody in a tree that is fully open, or in a plain list', () => {
    const text =
      '-Fleet (2)\n Vex Harrow\n    -Wing 1 (1)\n     (no commander)\n        -Squad 1 (1)\n         Mira Sol';
    const members = parseFleetPaste(text, shipId);
    expect(members).toEqual([named('Vex Harrow'), named('Mira Sol')]);
    expect(missingFromTree(text, members)).toBe(0);
    expect(missingFromTree('Vex Harrow\nMira Sol', members)).toBe(0);
  });
});

describe('subtracting a fleet', () => {
  it('takes fleet names out of Local, whatever the case', () => {
    expect(
      withoutFleetNames(['Vex', 'Mira'], [{ name: 'vex', system: null, shipTypeId: null }])
    ).toEqual(['Mira']);
  });

  const row = (typeId: number, distanceKm: number | null, name = ''): DscanRow => ({
    typeId,
    name,
    typeName: '',
    distanceKm,
  });
  const member = (name: string, system: string | null = 'Amamake') => ({
    name,
    system,
    shipTypeId: 22456,
  });
  const here = { system: 'Amamake', self: null };

  it('takes one hull per fleet ship, farthest first, and keeps the nearest', () => {
    const rows = [row(22456, 10), row(22456, null), row(22456, 500), row(29984, 3)];
    expect(splitFleetShips(rows, [member('a'), member('b')], here)).toEqual({
      kept: [0, 3],
      removed: [1, 2],
    });
  });

  it('prefers the ship named after the member', () => {
    const rows = [row(22456, null), row(22456, 10, "Vex's Sabre")];
    expect(splitFleetShips(rows, [member('Vex')], here).removed).toEqual([1]);
  });

  it('takes no ship for a member elsewhere, a plain name, an unknown system or yourself', () => {
    const rows = [row(22456, 10)];
    for (const [fleet, where] of [
      [[member('a', 'Jita')], here],
      [[member('a', null)], here],
      [[member('a')], { system: null, self: null }],
      [[member('a')], { system: 'Amamake', self: 'A' }],
    ] as const) {
      expect(splitFleetShips(rows, fleet, where).removed).toEqual([]);
    }
  });

  it('removes from the previous scan only the same type and ship name', () => {
    const previous = [row(22456, 5, 'Enemy'), row(22456, null, 'Friend'), row(22456, null)];
    expect(withoutRows(previous, [row(22456, 90, 'Friend')])).toEqual([previous[0], previous[2]]);
  });
});
