import { describe, expect, it } from 'vitest';
import type { DscanRow } from './parsePilotPaste';
import { nearLabel, scanSystem } from './scanSystem';

const SYSTEMS = new Map([
  ['amamake', 30002537],
  ['new caldari', 30000145],
  ['jita', 30000142],
  ['dal', 30002510],
  ['j105934', 31000005],
  ['mb-nky', 30004000],
]);
const systemIdOf = (name: string) => SYSTEMS.get(name.toLowerCase()) ?? null;
const SHIPS = new Set([587]);
const row = (name: string, distanceKm: number | null = null, typeId = 2015): DscanRow => ({
  typeId,
  name,
  typeName: '',
  distanceKm,
});
const read = (rows: DscanRow[]) => scanSystem(rows, systemIdOf, (typeId) => SHIPS.has(typeId));

describe('scanSystem', () => {
  it('takes the system and the nearest planet, moon or station with a distance', () => {
    expect(
      read([row('Amamake IV', 900), row('Amamake III - Moon 2', 400), row('Amamake III')])
    ).toEqual({ systemId: 30002537, near: { name: 'III - Moon 2', km: 400 } });
  });

  it('reads stations, belts, customs offices, stars and structures', () => {
    for (const name of [
      'Amamake III - Moon 2 - Brutor Tribe Bureau',
      'Amamake V - Asteroid Belt 1',
      'Customs Office (Amamake III)',
      'Amamake - Star',
      'Amamake - Home Fort - East',
    ]) {
      expect(read([row(name)])?.systemId).toBe(30002537);
    }
  });

  it('handles spaced, hyphenated and J-code system names', () => {
    expect(read([row('New Caldari II', 5)])?.systemId).toBe(30000145);
    expect(read([row('MB-NKY V - Moon 1', 5)])?.systemId).toBe(30004000);
    expect(read([row('J105934 III', 5)])?.systemId).toBe(31000005);
  });

  it('never reads a ship name or a stargate destination as the system', () => {
    expect(read([row('Jita IV', 1, 587)])).toBeNull();
    expect(read([row('Jita', 1), row('Stargate (Dal)', 1), row('Dal', 1)])).toBeNull();
  });

  it('has no near place when no celestial gives a distance', () => {
    expect(read([row('Amamake III')])).toEqual({ systemId: 30002537, near: null });
  });
});

describe('nearLabel', () => {
  it('drops the station name from a near place', () => {
    expect(nearLabel('III - Moon 2 - Brutor Tribe Bureau')).toBe('III - Moon 2');
    expect(nearLabel('III')).toBe('III');
  });
});
