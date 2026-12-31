import { readCachedRows } from '@/esi/cache';
import type { CharacterPlanet, CharacterPlanetDetail } from '@/esi/endpoints';
import { loadPi } from '@/sde/loadSde';
import { KEYS, readCachedColonyDetails } from './data';
import { mapPageColonies, soldTypes } from './map/mapPageView';
import { readCachedPlanetNames } from './names';
import { loadPiRosterSnapshot } from './roster';

export interface ColonyMaker {
  planetId: number;
  planetName: string | null;
  owner: string | null;
}

interface CachedColony {
  owner: string | null;
  planet: CharacterPlanet;
  detail: CharacterPlanetDetail | null;
}

async function ownColonies(characterId: number): Promise<CachedColony[]> {
  const lists = await readCachedRows<CharacterPlanet[]>([characterId], KEYS.planets);
  const planets = lists.get(characterId)?.data ?? [];
  const details = await readCachedColonyDetails(
    characterId,
    planets.map((planet) => planet.planet_id)
  );
  return planets.map((planet) => ({
    owner: null,
    planet,
    detail: details.get(planet.planet_id)?.data ?? null,
  }));
}

async function otherColonies(activeCharacterId: number): Promise<CachedColony[]> {
  const { colonies } = await loadPiRosterSnapshot(activeCharacterId);
  return [...colonies]
    .sort((a, b) => a.characterId - b.characterId)
    .map(({ characterName, planet, detail }) => ({ owner: characterName, planet, detail }));
}

export async function loadColonyMakers(
  characterId: number,
  allCharacters: boolean
): Promise<ReadonlyMap<number, ColonyMaker[]>> {
  const colonies = [
    ...(await ownColonies(characterId)),
    ...(allCharacters ? await otherColonies(characterId) : []),
  ];
  const makers = new Map<number, ColonyMaker[]>();
  if (colonies.length === 0) return makers;
  const nowMs = Date.now();
  const [pi, names] = await Promise.all([
    loadPi(),
    readCachedPlanetNames(colonies.map((colony) => colony.planet.planet_id)),
  ]);
  for (const { owner, planet, detail } of colonies) {
    if (!detail) continue;
    const [{ supply }] = mapPageColonies({
      pi,
      nowMs,
      colonies: [planet],
      details: new Map([[planet.planet_id, detail]]),
      planetRadiusKm: new Map(),
    });
    if (!supply) continue;
    const maker = {
      planetId: planet.planet_id,
      planetName: names.get(planet.planet_id) ?? null,
      owner,
    };
    for (const typeId of soldTypes(supply.advice, pi, nowMs)) {
      makers.set(typeId, [...(makers.get(typeId) ?? []), maker]);
    }
  }
  return makers;
}
