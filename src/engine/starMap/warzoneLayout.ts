import type { MapSystem, StarMapModel } from './model';
import { regionLayout, subGraph } from './regionLayout';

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
  if (members.length === 0) return { ...model, ...subGraph(model, []), regions: [] };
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
  const graph = subGraph(model, placed);
  return {
    ...model,
    ...graph,
    edges: graph.edges.map((e) => ({ ...e, kind: 'inner' })),
    regionView: true,
    warzoneView: true,
    size: size * Math.max(1, stretch) + SIDE_ROOM,
    extent: [...placed, { x: right + SIDE_ROOM, y: size / 2 }, { x: right / 2, y: top - TOP_ROOM }],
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
