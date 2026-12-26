import { describe, expect, it } from 'vitest';
import { parseFleetPaste, withoutFleetNames, withoutFleetShips } from './fleetPaste';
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
      { name: 'Kestrel Vane', shipTypeId: 29984 },
      { name: 'Ilsa Morrow', shipTypeId: 22456 },
    ]);
  });

  it('reads plain names, without repeats, skipping lines that are not names', () => {
    expect(parseFleetPaste('Vex Harrowgate\n\nvex harrowgate\n!!!\nMira', shipId)).toEqual([
      { name: 'Vex Harrowgate', shipTypeId: null },
      { name: 'Mira', shipTypeId: null },
    ]);
  });
});

describe('subtracting a fleet', () => {
  it('takes fleet names out of Local, whatever the case', () => {
    expect(withoutFleetNames(['Vex', 'Mira'], [{ name: 'vex', shipTypeId: null }])).toEqual([
      'Mira',
    ]);
  });

  it('takes one hull per fleet ship, farthest first, and keeps the nearest', () => {
    const row = (typeId: number, distanceKm: number | null): DscanRow => ({
      typeId,
      name: '',
      typeName: '',
      distanceKm,
    });
    const rows = [row(22456, 10), row(22456, null), row(22456, 500), row(29984, 3)];
    const fleet = [
      { name: 'a', shipTypeId: 22456 },
      { name: 'b', shipTypeId: 22456 },
      { name: 'c', shipTypeId: null },
    ];
    expect(withoutFleetShips(rows, fleet)).toEqual([0, 3]);
  });
});
