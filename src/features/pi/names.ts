import { ESI_FANOUT_CONCURRENCY, mapWithConcurrencyLimit } from '@/lib/concurrency';
import { loadStaticEntity, readCached, GLOBAL_CACHE_CHARACTER_ID } from '@/esi/cache';
import { lookupPlanet } from '@/sde/celestials';
import { lookupSolarSystem } from '@/sde/solarSystems';
import { planetName } from '@/sde/celestialNames';
import { getUniversePlanet, type UniversePlanet } from '@/sde/universeRecords';

const PLANET_INFO_PREFIX = 'planet-info';

function planetInfoKey(planetId: number): string {
  return `${PLANET_INFO_PREFIX}:${planetId}`;
}

async function bakedPlanet(planetId: number): Promise<UniversePlanet | null> {
  const planet = await lookupPlanet(planetId);
  const system = planet && (await lookupSolarSystem(planet.systemId));
  if (!planet || !system) return null;
  return {
    planet_id: planetId,
    name: planetName(system.name, planet.celestialIndex),
    system_id: planet.systemId,
    type_id: planet.typeId,
  };
}

export async function loadPlanetInfoRow(planetId: number): Promise<UniversePlanet | null> {
  const baked = await bakedPlanet(planetId).catch(() => null);
  if (baked) return baked;
  const result = await loadStaticEntity(PLANET_INFO_PREFIX, planetId, getUniversePlanet);
  return result?.data ?? null;
}

export async function loadPlanetName(planetId: number): Promise<string | null> {
  return (await loadPlanetInfoRow(planetId))?.name ?? null;
}

export async function loadPlanetNames(planetIds: readonly number[]): Promise<Map<number, string>> {
  const unique = [...new Set(planetIds)];
  const names = new Map<number, string>();
  await mapWithConcurrencyLimit(unique, ESI_FANOUT_CONCURRENCY, async (planetId) => {
    const name = await loadPlanetName(planetId).catch(() => null);
    if (name) names.set(planetId, name);
  });
  return names;
}

export async function readCachedPlanetNames(
  planetIds: readonly number[]
): Promise<Map<number, string>> {
  const unique = [...new Set(planetIds)];
  const names = new Map<number, string>();
  await Promise.all(
    unique.map(async (planetId) => {
      const baked = await bakedPlanet(planetId).catch(() => null);
      if (baked) {
        names.set(planetId, baked.name);
        return;
      }
      const info = await readCached<{ name?: string }>(
        GLOBAL_CACHE_CHARACTER_ID,
        planetInfoKey(planetId)
      );
      if (info?.name) names.set(planetId, info.name);
    })
  );
  return names;
}
