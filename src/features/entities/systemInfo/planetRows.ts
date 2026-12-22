import type { PlanetType } from '@/engine/pi/goalTypes';
import { PLANET_TYPE_ID } from '@/features/pi/planetTypeIcons';
import type { PiRawResource } from '@/sde/types';

export interface PlanetRow {
  planetId: number;
  index: number;
  type: PlanetType;
  diameterKm: number | null;
  resources: string[];
}

const TYPE_BY_ID = new Map(
  (Object.entries(PLANET_TYPE_ID) as [PlanetType, number][]).map(([type, id]) => [id, type])
);

export function planetRows(
  triples: readonly number[],
  radiusKm: Readonly<Record<string, number>>,
  raw: readonly PiRawResource[]
): PlanetRow[] {
  const rows: PlanetRow[] = [];
  for (let i = 0; i + 2 < triples.length; i += 3) {
    const [planetId, typeId, index] = triples.slice(i, i + 3);
    const type = TYPE_BY_ID.get(typeId);
    if (!type) continue;
    const radius = radiusKm[planetId];
    rows.push({
      planetId,
      index,
      type,
      diameterKm: radius ? radius * 2 : null,
      resources: raw.filter((r) => r.planetTypes.includes(type)).map((r) => r.name),
    });
  }
  return rows.sort((a, b) => a.index - b.index);
}
