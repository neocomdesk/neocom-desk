import type { MapSystem, StarMapModel } from './model';
import { regionLayout } from './regionLayout';

const LABEL_ROOM = 0.08;
const SIDE_ROOM = 170;
const TOP_ROOM = 95;
const REGION_LIFT = 75;
const NAMED_REGION_SYSTEMS = 5;

export interface WarzoneLayout {
  stretch: number;
  gap: number;
}

export function warzoneModel(
  model: StarMapModel,
  ids: ReadonlySet<number>,
  namedIds: ReadonlySet<number>,
  { stretch, gap }: WarzoneLayout
): StarMapModel {
  const members = model.systems.filter((s) => ids.has(s.id));
  if (members.length === 0)
    return { ...model, systems: [], byId: new Map(), indexOf: new Map(), edges: [], regions: [] };
  const spread = (values: number[]) => Math.max(...values) - Math.min(...values);
  const span = Math.max(spread(members.map((s) => s.x)), spread(members.map((s) => s.y)));
  const labelRoom = members
    .filter((s) => namedIds.has(s.id))
    .map((s) => ({ x: s.x + span * LABEL_ROOM, y: s.y }));
  const { points, size } = regionLayout([...members, ...labelRoom], gap);
  const placed: MapSystem[] = members.map((s, i) => ({
    ...s,
    x: points[i].x * stretch,
    y: points[i].y,
  }));
  const right = Math.max(...placed.map((s) => s.x));
  const top = Math.min(...placed.map((s) => s.y));
  const systems: MapSystem[] = [
    ...placed,
    { ...placed[0], id: -1, name: '', x: right + SIDE_ROOM, y: size / 2 },
    { ...placed[0], id: -2, name: '', x: right / 2, y: top - TOP_ROOM },
  ];
  const byId = new Map(systems.map((s) => [s.id, s]));
  return {
    ...model,
    regionView: true,
    warzoneView: true,
    size: size * Math.max(1, stretch) + SIDE_ROOM,
    systems,
    byId,
    indexOf: new Map(systems.map((s, i) => [s.id, i])),
    edges: model.edges.flatMap((e) => {
      const a = byId.get(e.a.id);
      const b = byId.get(e.b.id);
      return a && b ? [{ a, b, kind: 'inner' as const }] : [];
    }),
    neighbours: new Map(
      systems.map((s) => [s.id, (model.neighbours.get(s.id) ?? []).filter((id) => byId.has(id))])
    ),
    regions: model.regions.flatMap((region) => {
      const own = placed.filter((s) => s.regionId === region.id);
      if (own.length < NAMED_REGION_SYSTEMS) return [];
      return [
        {
          ...region,
          x: own.reduce((sum, s) => sum + s.x, 0) / own.length,
          y: Math.min(...own.map((s) => s.y)) - REGION_LIFT,
        },
      ];
    }),
  };
}
