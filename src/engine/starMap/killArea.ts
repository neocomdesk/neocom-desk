import { areaSystems } from './markedArea';
import type { MapSystem, StarMapModel } from './model';
import { REGION_FRAME, regionLayout } from './regionLayout';

const RADIUS = 2;
const MAX_SYSTEMS = 14;
const LABEL_ROOM = { x: 76, y: 14 };

export interface KillAreaFrame {
  width: number;
  height: number;
  pad: number;
  gap: number;
}

export interface KillAreaNode {
  system: MapSystem;
  jumps: number;
  x: number;
  y: number;
  labelAbove: boolean;
}

export interface KillArea {
  radius: number;
  nodes: KillAreaNode[];
  edges: { a: KillAreaNode; b: KillAreaNode }[];
}

function labelsAbove(points: readonly { x: number; y: number }[]): boolean[] {
  const above = points.map(() => false);
  points.forEach((p, i) => {
    above[i] = points.some(
      (q, j) =>
        j < i &&
        !above[j] &&
        Math.abs(p.x - q.x) < LABEL_ROOM.x &&
        Math.abs(p.y - q.y) < LABEL_ROOM.y
    );
  });
  return above;
}

export function killArea(
  model: StarMapModel,
  systemId: number,
  { width, height, pad, gap }: KillAreaFrame
): KillArea | null {
  if (!model.byId.has(systemId)) return null;
  const around = [...areaSystems(model.neighbours, systemId, RADIUS)];
  const radius = around.length > MAX_SYSTEMS ? 1 : RADIUS;
  const members = around
    .filter(([, jumps]) => jumps <= radius)
    .map(([id, jumps]) => ({ system: model.byId.get(id)!, jumps }));
  const inner = { width: width - 2 * pad, height: height - 2 * pad };
  const { points } = regionLayout(
    members.map(({ system }) => system),
    (gap / Math.min(inner.width, inner.height)) * REGION_FRAME
  );
  const spanX = Math.max(...points.map(({ x }) => x));
  const spanY = Math.max(...points.map(({ y }) => y));
  const along = (value: number, span: number, room: number) =>
    span < 1 ? room / 2 : (value / span) * room;
  const placed = points.map(({ x, y }) => ({
    x: pad + along(x, spanX, inner.width),
    y: pad + along(y, spanY, inner.height),
  }));
  const above = labelsAbove(placed);
  const nodes = members.map((member, i) => ({
    ...member,
    ...placed[i]!,
    labelAbove: above[i]!,
  }));
  const byId = new Map(nodes.map((node) => [node.system.id, node]));
  const edges = nodes.flatMap((a) =>
    (model.neighbours.get(a.system.id) ?? []).flatMap((id) => {
      const b = byId.get(id);
      return b && a.system.id < id ? [{ a, b }] : [];
    })
  );
  return { radius, nodes, edges };
}
