import type { TopCount, TopKills } from '@/engine/route/topKills';
import { resolveNames } from '@/features/character/names';
import { loadMoonNames } from '@/features/character/moonNames';
import { loadPlanetName } from '@/features/pi/names';
import { resolveKillLocations } from '@/features/travel/routeKillsData';
import type { SystemTopEntry } from '@/lib/zkillboardSystemStats';

export const TOP_ROWS = 5;
const LOCATION_CANDIDATES = TOP_ROWS * 2;

function withNames(
  entries: readonly TopCount[],
  nameOf: (id: number) => string | null | undefined
): SystemTopEntry[] {
  return entries.flatMap((entry) => {
    const name = nameOf(entry.id);
    return name ? [{ ...entry, name }] : [];
  });
}

async function locationNames(ids: readonly number[]): Promise<Map<number, string>> {
  const names = new Map<number, string>();
  for (const [id, location] of await resolveKillLocations(ids)) names.set(id, location.name);
  const celestials = ids.filter((id) => !names.has(id));
  await Promise.all(
    celestials.map(async (id) => {
      const planet = await loadPlanetName(id).catch(() => null);
      if (planet) names.set(id, planet);
    })
  );
  const moons = await loadMoonNames(celestials.filter((id) => !names.has(id)));
  return new Map([...names, ...moons]);
}

export async function nameTopKills(counted: TopKills) {
  const corporations = counted.corporations.slice(0, TOP_ROWS);
  const locations = counted.locations.slice(0, LOCATION_CANDIDATES);
  const [corpNames, placeNames] = await Promise.all([
    resolveNames(corporations.map((entry) => entry.id)),
    locationNames(locations.map((entry) => entry.id)),
  ]);
  return {
    ships: counted.ships,
    corporations: withNames(corporations, (id) => corpNames.get(id)),
    locations: withNames(locations, (id) => placeNames.get(id)).slice(0, TOP_ROWS),
  };
}
