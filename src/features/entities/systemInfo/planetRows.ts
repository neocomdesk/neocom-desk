import { localResourcesFor } from '@/features/pi/systemPlanetModel';
import type { PlanetType } from '@/esi/endpoints';
import type { PiData, PiRawResource } from '@/sde/types';

export interface PlanetRow {
  planetId: number;
  index: number;
  type: PlanetType;
  diameterKm: number | null;
  resources: PiRawResource[];
}

export function planetRows(
  triples: readonly number[],
  radiusKm: Readonly<Record<string, number>>,
  pi: PiData
): PlanetRow[] {
  const rows: PlanetRow[] = [];
  for (let i = 0; i + 2 < triples.length; i += 3) {
    const [planetId, typeId, index] = triples.slice(i, i + 3);
    const type = pi.planetTypeByTypeId[typeId];
    if (!type) continue;
    const radius = radiusKm[planetId];
    rows.push({
      planetId,
      index,
      type,
      diameterKm: radius ? radius * 2 : null,
      resources: localResourcesFor(type, pi),
    });
  }
  return rows.sort((a, b) => a.index - b.index);
}

export interface PlanetGroup {
  type: PlanetType;
  planets: PlanetRow[];
  resources: PiRawResource[];
}

export function planetGroups(rows: readonly PlanetRow[]): PlanetGroup[] {
  const groups = new Map<PlanetType, PlanetGroup>();
  for (const row of rows) {
    const group = groups.get(row.type);
    if (group) group.planets.push(row);
    else groups.set(row.type, { type: row.type, planets: [row], resources: row.resources });
  }
  return [...groups.values()].sort((a, b) => b.planets.length - a.planets.length);
}

export const LARGEST_PLANET_PX = 52;
const SMALLEST_PX = 12;
const UNKNOWN_PX = 20;

export function drawnPlanetSizes(rows: readonly PlanetRow[]): Map<number, number> {
  const largest = Math.max(0, ...rows.map((row) => row.diameterKm ?? 0));
  return new Map(
    rows.map(({ planetId, diameterKm }) => [
      planetId,
      diameterKm === null
        ? UNKNOWN_PX
        : Math.max(SMALLEST_PX, Math.round(LARGEST_PLANET_PX * Math.sqrt(diameterKm / largest))),
    ])
  );
}
