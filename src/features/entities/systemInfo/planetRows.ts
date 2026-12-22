import { localResourcesFor } from '@/features/pi/systemPlanetModel';
import type { PlanetType } from '@/esi/endpoints';
import type { PiData } from '@/sde/types';

export interface PlanetRow {
  planetId: number;
  index: number;
  type: PlanetType;
  diameterKm: number | null;
  resources: string[];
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
      resources: localResourcesFor(type, pi).map((r) => r.name),
    });
  }
  return rows.sort((a, b) => a.index - b.index);
}
