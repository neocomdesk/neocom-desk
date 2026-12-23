import { piTier } from '@/engine/pi/chain';
import type { PlanetType } from '@/engine/pi/goalTypes';
import type { PiData, PiFactoryKind } from '@/sde/types';

export type MapTier = 0 | 1 | 2 | 3 | 4;

const PLANET_ORDER: readonly PlanetType[] = [
  'barren',
  'gas',
  'ice',
  'lava',
  'oceanic',
  'plasma',
  'storm',
  'temperate',
];

export type MapFacility = 'extractor' | PiFactoryKind;

export interface MapProduct {
  typeId: number;
  name: string;
  tier: MapTier;
  inputs: number[];
  raws: number[];
  hosts: PlanetType[];
  facility: MapFacility;
}

export interface MapGraph {
  tiers: Record<MapTier, MapProduct[]>;
  byId: ReadonlyMap<number, MapProduct>;
  planetTypes: readonly PlanetType[];
}

const byName = (a: MapProduct, b: MapProduct) => a.name.localeCompare(b.name);

export function buildMapGraph(pi: PiData): MapGraph {
  const byId = new Map<number, MapProduct>();
  const rawLeaves = (id: number): number[] => {
    const schematic = pi.schematics[String(id)];
    if (!schematic) return [id];
    return [...new Set(schematic.inputs.flatMap((input) => rawLeaves(input.typeID)))].sort(
      (a, b) => a - b
    );
  };
  for (const raw of pi.raw) {
    byId.set(raw.typeID, {
      typeId: raw.typeID,
      name: raw.name,
      tier: 0,
      inputs: [],
      raws: [raw.typeID],
      hosts: [...raw.planetTypes],
      facility: 'extractor',
    });
  }
  for (const [key, schematic] of Object.entries(pi.schematics)) {
    const typeId = Number(key);
    byId.set(typeId, {
      typeId,
      name: schematic.name,
      tier: piTier(typeId, pi) as MapTier,
      inputs: schematic.inputs.map((input) => input.typeID),
      raws: rawLeaves(typeId),
      hosts: [...schematic.planetTypes],
      facility: schematic.facility,
    });
  }
  const all = [...byId.values()];
  const tiers: Record<MapTier, MapProduct[]> = { 0: [], 1: [], 2: [], 3: [], 4: [] };
  tiers[0] = all.filter((p) => p.tier === 0).sort(byName);
  const p1 = all.filter((p) => p.tier === 1);
  tiers[1] = tiers[0]
    .map((raw) => p1.find((p) => p.inputs[0] === raw.typeId))
    .filter((p): p is MapProduct => p !== undefined);
  for (const tier of [2, 3, 4] as const)
    tiers[tier] = all.filter((p) => p.tier === tier).sort(byName);
  const present = new Set(all.flatMap((p) => p.hosts));
  return { tiers, byId, planetTypes: PLANET_ORDER.filter((type) => present.has(type)) };
}

export function canMake(graph: MapGraph, typeId: number, types: ReadonlySet<PlanetType>): boolean {
  const product = graph.byId.get(typeId);
  if (!product) return false;
  if (product.tier === 0) return product.hosts.some((type) => types.has(type));
  if (!product.hosts.some((type) => types.has(type))) return false;
  return product.raws.every((raw) => graph.byId.get(raw)!.hosts.some((type) => types.has(type)));
}
