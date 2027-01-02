import { clamp } from '../math';
import type { MapExit, MapSystem, StarMapModel } from './model';

interface Point {
  x: number;
  y: number;
}

interface Box extends Point {
  w: number;
  h: number;
}

type Link = readonly [Point, Point];

export const EXIT_CLEARANCE = 48;
const STEM_LENGTHS = [62, 78, 96, 120, 150, 190, 240, 320, 450, 650, 950];
const ANGLES = 48;
const PASSES = 3;
const STEM_CLEARANCE = 26;
const LINE_CLEARANCE = 20;
const NAME_GAP = 24;
const NAME_HEIGHT = 26;
const LETTER_WIDTH = 10.5;
const COST = {
  length: 1 / 40,
  outside: 1 / 30,
  coversLine: 3,
  stemNearSystem: 10,
  stemCrossesGate: 3,
  stemCrossesExit: 8,
  noRoomForName: 14,
  markerUnderName: 1,
};

const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

function distanceToLink(p: Point, [a, b]: Link): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1);
  const k = clamp(t, 0, 1);
  return distance(p, { x: a.x + k * dx, y: a.y + k * dy });
}

const side = (p: Point, [a, b]: Link): number =>
  Math.sign((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x));

const crosses = (l: Link, m: Link): boolean =>
  side(l[0], m) * side(l[1], m) < 0 && side(m[0], l) * side(m[1], l) < 0;

const overlaps = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const nameRight = (p: Point, letters: number): Box => ({
  x: p.x + NAME_GAP,
  y: p.y - NAME_HEIGHT / 2,
  w: letters * LETTER_WIDTH,
  h: NAME_HEIGHT,
});

const nameLeft = (p: Point, letters: number): Box => ({
  ...nameRight(p, letters),
  x: p.x - NAME_GAP - letters * LETTER_WIDTH,
});

const dotBox = (p: Point): Box => ({
  x: p.x - NAME_GAP,
  y: p.y - NAME_GAP,
  w: 2 * NAME_GAP,
  h: 2 * NAME_GAP,
});

type Gate = Omit<MapExit, 'x' | 'y'>;

interface Spot extends Point {
  name: Box | null;
}

export const exitTarget = ({ regionName }: Pick<MapExit, 'regionName'>): string =>
  `→ ${regionName}`;

export const exitLabel = (exit: Pick<MapExit, 'name' | 'regionName'>): string =>
  `${exit.name} ${exitTarget(exit)}`;

function gatesOut(model: StarMapModel, systems: readonly MapSystem[]): Gate[] {
  const inside = new Set(systems.map((s) => s.id));
  return systems.flatMap((from) =>
    (model.neighbours.get(from.id) ?? []).flatMap((id): Gate[] => {
      const far = inside.has(id) ? undefined : model.byId.get(id);
      if (!far) return [];
      const regionName = model.regionName(far.regionId);
      return [{ id, name: far.name, regionId: far.regionId, regionName, from }];
    })
  );
}

interface Surroundings {
  systems: readonly MapSystem[];
  size: number;
  links: readonly Link[];
  taken: readonly Box[];
  exits: readonly { spot: Spot; from: Point }[];
}

function costOf(p: Point, gate: Gate, around: Surroundings): { cost: number; name: Box | null } {
  const { from } = gate;
  const { systems, size, links, taken, exits } = around;
  const stem: Link = [from, p];
  const count = <T>(list: readonly T[], test: (item: T) => boolean) => list.filter(test).length;
  const outside = [-p.x, -p.y, p.x - size, p.y - size].reduce((sum, d) => sum + Math.max(0, d), 0);
  const letters = exitLabel(gate).length;
  const name =
    [nameRight(p, letters), nameLeft(p, letters)].find(
      (box) =>
        !taken.some((other) => overlaps(box, other)) &&
        !exits.some(
          ({ spot }) => overlaps(box, dotBox(spot)) || (spot.name && overlaps(box, spot.name))
        )
    ) ?? null;
  const cost =
    COST.length * distance(from, p) +
    COST.outside * outside +
    COST.coversLine * count(links, (l) => distanceToLink(p, l) < LINE_CLEARANCE) +
    COST.stemCrossesGate * count(links, (l) => crosses(stem, l)) +
    COST.stemNearSystem *
      count(systems, (s) => s !== from && distanceToLink(s, stem) < STEM_CLEARANCE) +
    COST.stemCrossesExit *
      count(
        exits,
        (e) => crosses(stem, [e.from, e.spot]) || distanceToLink(e.spot, stem) < STEM_CLEARANCE
      ) +
    COST.markerUnderName *
      count(exits, (e) => e.spot.name !== null && overlaps(dotBox(p), e.spot.name)) +
    (name ? 0 : COST.noRoomForName);
  return { cost, name };
}

function bestSpot(gate: Gate, around: Surroundings): Spot {
  const { from } = gate;
  let best: Spot = { x: from.x, y: from.y, name: null };
  let bestCost = Infinity;
  for (const length of STEM_LENGTHS) {
    if (COST.length * length >= bestCost) break;
    for (let k = 0; k < ANGLES; k++) {
      const angle = (k * 2 * Math.PI) / ANGLES;
      const p = { x: from.x + Math.cos(angle) * length, y: from.y + Math.sin(angle) * length };
      if (around.systems.some((s) => distance(s, p) < EXIT_CLEARANCE)) continue;
      if (around.exits.some((e) => distance(e.spot, p) < EXIT_CLEARANCE)) continue;
      const { cost, name } = costOf(p, gate, around);
      if (cost >= bestCost) continue;
      best = { ...p, name };
      bestCost = cost;
    }
  }
  return best;
}

export function regionExits(
  model: StarMapModel,
  view: Pick<StarMapModel, 'systems' | 'edges' | 'size'>
): MapExit[] {
  const { systems, size } = view;
  const gates = gatesOut(model, systems);
  const links = view.edges.map((e): Link => [e.a, e.b]);
  const taken = systems.flatMap((s) => [dotBox(s), nameRight(s, s.name.length)]);
  const spots = new Map<Gate, Spot>();
  for (let pass = 0; pass < PASSES; pass++)
    for (const gate of gates) {
      spots.delete(gate);
      const exits = [...spots].map(([{ from }, spot]) => ({ from, spot }));
      spots.set(gate, bestSpot(gate, { systems, size, links, taken, exits }));
    }
  return gates.map((gate) => ({ ...gate, x: spots.get(gate)!.x, y: spots.get(gate)!.y }));
}
