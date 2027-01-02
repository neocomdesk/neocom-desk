import { describe, expect, it } from 'vitest';
import type { FwSystemState } from '@/engine/starMap/fwNearest';
import type { MapSystem, StarMapModel } from '@/engine/starMap/model';
import { warzoneModel } from '@/engine/starMap/warzoneLayout';
import {
  captureQuarters,
  heldCount,
  heldHistory,
  isHot,
  shownContested,
  warRows,
  WARZONE_SIDES,
} from './warzone';

const system = (id: number, regionId = 10): MapSystem => ({
  id,
  name: `S${id}`,
  x: id * 100,
  y: (id % 3) * 100,
  security: 0.3,
  regionId,
  constellationId: 1,
});

function chain(count: number): StarMapModel {
  const systems = Array.from({ length: count }, (_, i) => system(i + 1));
  const byId = new Map(systems.map((s) => [s.id, s]));
  return {
    size: 1000,
    systems,
    byId,
    indexOf: new Map(systems.map((s, i) => [s.id, i])),
    edges: systems.slice(1).map((b, i) => ({ a: systems[i], b, kind: 'inner' as const })),
    neighbours: new Map(
      systems.map((s) => [s.id, [s.id - 1, s.id + 1].filter((id) => byId.has(id))])
    ),
    regions: [{ id: 10, name: 'Metropolis', x: 0, y: 0 }],
    regionName: () => 'Metropolis',
    regionFactionId: () => undefined,
    constellationName: () => '',
  };
}

const state = (
  faction: FwSystemState['faction'],
  contested = 0,
  vulnerable = false
): FwSystemState => ({ faction, contested, vulnerable });

const WAR = new Map<number, FwSystemState>([
  [1, state('amarr', 10)],
  [2, state('amarr', 30)],
  [3, state('amarr', 69)],
  [4, state('minmatar', 100, true)],
  [5, state('caldari', 99)],
]);
const SOUTH = WARZONE_SIDES['amarr-minmatar'];

describe('warRows', () => {
  const rows = warRows(WAR, SOUTH, chain(5), new Map([[3, 8.8]]));
  it('places systems by their distance from the enemy', () => {
    expect(Object.fromEntries(rows.map((r) => [r.id, r.position]))).toEqual({
      1: 'rear',
      2: 'command',
      3: 'front',
      4: 'front',
    });
  });
  it('lists the vulnerable system first, then the most contested', () => {
    expect(rows.map((r) => r.id)).toEqual([4, 3, 2, 1]);
  });
  it('knows the change only where it was measured', () => {
    expect(rows.find((r) => r.id === 3)?.change).toBe(8.8);
    expect(rows.find((r) => r.id === 2)?.change).toBeNull();
  });
});

describe('warRows at the edge of the warzone', () => {
  const NORTH = WARZONE_SIDES['caldari-gallente'];
  const HOME = 10;
  const OUTSIDE = 20;
  const edge = (outsideOwner: number | undefined, security = 0.3) => {
    const inner = chain(3);
    const outside = { ...system(9, OUTSIDE), security };
    return {
      ...inner,
      byId: new Map([...inner.byId, [9, outside]]),
      neighbours: new Map([...inner.neighbours, [1, [2, 9]], [9, [1]]]),
      regionFactionId: (id: number) =>
        id === OUTSIDE ? outsideOwner : id === HOME ? 500001 : undefined,
    };
  };
  const held = (faction: FwSystemState['faction']) =>
    new Map([1, 2, 3].map((id) => [id, state(faction)]));
  const positions = (rows: ReturnType<typeof warRows>) =>
    Object.fromEntries(rows.map((r) => [r.id, r.position]));

  it('counts a gate to the enemy empire outside the warzone as Frontline', () => {
    expect(positions(warRows(held('caldari'), NORTH, edge(500004), null))).toEqual({
      1: 'front',
      2: 'command',
      3: 'rear',
    });
  });
  it("is not Frontline when that space belongs to the holder's own empire", () => {
    expect(positions(warRows(held('gallente'), NORTH, edge(500004), null))[1]).toBe('rear');
  });
  it.each([
    ['an empire not in this war', 500003],
    ['no empire', undefined],
    ['a pirate faction', 500010],
  ])('ignores a gate to %s', (_name, owner) => {
    expect(positions(warRows(held('caldari'), NORTH, edge(owner), null))[1]).toBe('rear');
  });
  it('ignores a gate to nullsec, even in a region the SDE gives to the enemy empire', () => {
    expect(positions(warRows(held('caldari'), NORTH, edge(500004, -0.1), null))[1]).toBe('rear');
  });
  it('ignores a gate into the other warzone', () => {
    const war = held('caldari').set(9, state('minmatar'));
    expect(positions(warRows(war, NORTH, edge(500004), null))[1]).toBe('rear');
  });
});

describe('capture figures', () => {
  it('closes the ring only at capture', () => {
    expect([0, 24, 25, 69, 94, 100].map(captureQuarters)).toEqual([0, 0, 1, 2, 3, 3]);
  });
  it('never prints 100% for a system that is not vulnerable', () => {
    expect(shownContested(state('amarr', 100))).toBe(99);
  });
  it('names systems from a quarter contested', () => {
    expect([state('amarr', 24), state('amarr', 25), state('amarr', 0, true)].map(isHot)).toEqual([
      false,
      true,
      true,
    ]);
  });
  it('counts what each side holds', () => {
    expect([heldCount(WAR, 'amarr'), heldCount(WAR, 'gallente')]).toEqual([3, 0]);
  });
});

describe('heldHistory', () => {
  const day = (date: string, amarr: number, minmatar: number) => ({
    date,
    held: new Map([
      [500003, amarr],
      [500002, minmatar],
    ]),
  });
  it('follows the side that leads now', () => {
    expect(heldHistory([day('2026-12-23', 40, 30), day('2026-12-24', 33, 37)], SOUTH)).toEqual({
      faction: 'minmatar',
      points: [
        { date: '2026-12-23', day: 0, held: 30 },
        { date: '2026-12-24', day: 1, held: 37 },
      ],
      change: 7,
    });
  });
  it('keeps gaps in the saved days, covers 30 calendar days and skips a day it knows nothing of', () => {
    const history = heldHistory(
      [
        day('2026-11-01', 40, 30),
        day('2026-12-10', 41, 29),
        { date: '2026-12-11', held: new Map() },
        day('2026-12-24', 42, 28),
      ],
      SOUTH
    );
    expect(history?.points.map((p) => [p.date, p.day])).toEqual([
      ['2026-12-10', 0],
      ['2026-12-24', 14],
    ]);
  });
  it('has nothing to say without a stored day', () => {
    expect(heldHistory([], SOUTH)).toBeNull();
  });
});

describe('warzoneModel', () => {
  const model = warzoneModel(chain(8), new Set([1, 2, 3, 4, 5, 6]), new Set([3]), {
    stretch: 1.5,
    gap: 92,
  });
  it('shows no exit, though its gates lead out of it', () => {
    expect(model.exits).toBeUndefined();
    expect(model.neighbours.get(6)).toEqual([5]);
  });

  it('keeps only the warzone, its gates and its region name', () => {
    expect(model.systems.map((s) => s.id)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(model.extent!.length).toBeGreaterThan(model.systems.length);
    expect(model.edges).toHaveLength(5);
    expect(model.regions.map((r) => r.name)).toEqual(['Metropolis']);
  });
  it('is empty, not broken, before any system is known', () => {
    expect(warzoneModel(chain(3), new Set(), new Set(), { stretch: 1, gap: 92 }).systems).toEqual(
      []
    );
  });
});
