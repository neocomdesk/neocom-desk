import { describe, expect, it } from 'vitest';
import { parseFleetPaste, splitFleetShips, withoutFleetNames, withoutRows } from './fleetPaste';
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

  it('reads plain names, without repeats, skipping lines that are not names', () => {
    expect(parseFleetPaste('Vex Harrowgate\n\nvex harrowgate\n!!!\nMira', shipId)).toEqual([
      { name: 'Vex Harrowgate', system: null, shipTypeId: null },
      { name: 'Mira', system: null, shipTypeId: null },
    ]);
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
