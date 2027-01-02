import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { JumpGraphData, SolarSystemEntry, StarMapData } from '@/sde/marketTypes';
import { buildStarMapModel } from './model';
import { EXIT_CLEARANCE } from './regionExits';
import { REGION_GAP, regionLayout, regionModel } from './regionLayout';

const baked = <T>(file: string): T =>
  JSON.parse(readFileSync(resolve(process.cwd(), 'public/data/market', file), 'utf8')) as T;
const newEden = buildStarMapModel(
  baked<StarMapData>('starMap.json'),
  baked<SolarSystemEntry[]>('systems.json'),
  baked<JumpGraphData>('jumps.json')
);
const PLACID = 10000048;
const SINQ_LAISON = 10000032;
const SCALDING_PASS = 10000008;
const YASNA_ZAKH = 10001000;

const distance = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);

const gatesOf = (regionId: number) =>
  newEden.systems
    .filter((s) => s.regionId === regionId)
    .flatMap((s) =>
      (newEden.neighbours.get(s.id) ?? [])
        .filter((id) => newEden.byId.get(id)!.regionId !== regionId)
        .map((id) => `${s.id}-${id}`)
    )
    .sort();

describe('region exits', () => {
  it('gives Placid one exit per gate leaving it, each naming its system and region', () => {
    const exits = regionModel(newEden, PLACID).exits!;
    expect(exits).toHaveLength(15);
    expect(exits.map((e) => `${e.from.id}-${e.id}`).sort()).toEqual(gatesOf(PLACID));
    for (const e of exits) {
      const far = newEden.byId.get(e.id)!;
      expect(e.name).toBe(far.name);
      expect(e.regionId).toBe(far.regionId);
      expect(e.regionName).toBe(newEden.regionName(far.regionId));
      expect(e.regionName).not.toBe('');
    }
  });

  it('keeps an exit out of the region: no member, no gate link, no route neighbour', () => {
    const view = regionModel(newEden, PLACID);
    expect(new Set(view.systems.map((s) => s.regionId))).toEqual(new Set([PLACID]));
    for (const e of view.exits!) {
      expect(view.byId.has(e.id)).toBe(false);
      expect(view.indexOf.has(e.id)).toBe(false);
      expect(view.neighbours.get(e.from.id)).not.toContain(e.id);
    }
    expect(view.edges.every((e) => view.byId.has(e.a.id) && view.byId.has(e.b.id))).toBe(true);
  });

  it('leaves the region systems where the layout put them, at their minimum spacing', () => {
    const view = regionModel(newEden, PLACID);
    const members = newEden.systems.filter((s) => s.regionId === PLACID);
    const { points } = regionLayout(members, REGION_GAP);
    expect(view.systems.map(({ x, y }) => ({ x, y }))).toEqual(points);
  });

  it.each([
    ['Placid', PLACID],
    ['the region with the most exits', SINQ_LAISON],
    ['a nullsec region', SCALDING_PASS],
    ['a region of one system', YASNA_ZAKH],
  ])('covers no system and no other exit in %s, and Fit includes them', (_, regionId) => {
    const view = regionModel(newEden, regionId);
    const exits = view.exits!;
    expect(exits.map((e) => `${e.from.id}-${e.id}`).sort()).toEqual(gatesOf(regionId));
    exits.forEach((e, i) => {
      for (const s of view.systems) expect(distance(s, e)).toBeGreaterThanOrEqual(EXIT_CLEARANCE);
      for (const other of exits.slice(i + 1))
        expect(distance(other, e)).toBeGreaterThanOrEqual(EXIT_CLEARANCE);
      expect(view.extent).toContain(e);
    });
  });

  it('shows an outside system beside each border system that leads to it', () => {
    const toy = buildStarMapModel(
      {
        size: 1000,
        systems: [1, 0, 0, 20, 2, 90, 0, 20, 3, 500, 0, 30],
        constellations: {},
        regions: { 10: 'Near', 11: 'Far' },
        regionFactions: {},
      },
      [
        { id: 1, name: 'A', security: 0.9, regionId: 10 },
        { id: 2, name: 'B', security: 0.9, regionId: 10 },
        { id: 3, name: 'C', security: 0.8, regionId: 11 },
      ],
      { 1: [2, 3], 2: [1, 3], 3: [1, 2] }
    );
    const exits = regionModel(toy, 10).exits!;
    expect(exits.map((e) => [e.from.name, e.name, e.regionName])).toEqual([
      ['A', 'C', 'Far'],
      ['B', 'C', 'Far'],
    ]);
    expect(distance(exits[0], exits[0].from)).toBeLessThan(distance(exits[0], exits[1].from));
    expect(distance(exits[1], exits[1].from)).toBeLessThan(distance(exits[1], exits[0].from));
  });
});
