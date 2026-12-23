import { db, type CharacterRecord } from '@/db';
import { ESI_REGISTRY } from '@/esi/registry';
import { readCachedRows } from '@/esi/cache';
import type { CharacterPlanet, CharacterPlanetDetail } from '@/esi/endpoints';
import { fanOutAllCharacters } from '@/features/character/allCharactersFanOut';
import { KEYS, loadAllColonyDetails, loadCharacterPlanets, readCachedColonyDetails } from './data';
import { loadPilotPiSkills, UNKNOWN_PI_SKILLS, type PilotPiSkills } from './pilotPiSkills';

const PLANETS_SCOPE = ESI_REGISTRY.getCharacterPlanets.scope;

export interface RosterCharacter {
  characterId: number;
  name: string;
}

export interface EmptyRosterCharacter extends RosterCharacter {
  fetchedAt: Date;
}

export interface RosterColony {
  characterId: number;
  characterName: string;
  planet: CharacterPlanet;
  detail: CharacterPlanetDetail | null;
  detailFetchedAt?: Date;
  oldestFetchedAt: Date;
}

export interface PiRosterSnapshot {
  colonies: RosterColony[];
  skipped: RosterCharacter[];
  notLoaded: RosterCharacter[];
  noColonies: EmptyRosterCharacter[];
}

const EMPTY_SNAPSHOT: PiRosterSnapshot = {
  colonies: [],
  skipped: [],
  notLoaded: [],
  noColonies: [],
};

function ref({ characterId, name }: CharacterRecord): RosterCharacter {
  return { characterId, name };
}

const LIVE = { longGrace: true };

export type RosterSkills = ReadonlyMap<number, PilotPiSkills>;

export interface RosterRefresh {
  skills: RosterSkills;
  live: ReadonlySet<number>;
}

export async function refreshPiRoster(activeCharacterId: number): Promise<RosterRefresh> {
  const others = (await db.characters.toArray()).filter(
    (character) => character.characterId !== activeCharacterId
  );
  const { entries } = await fanOutAllCharacters({
    scope: PLANETS_SCOPE,
    characters: others,
    load: async (character) => {
      const { characterId } = character;
      const list = await loadCharacterPlanets(characterId, LIVE);
      const planets = list.cached?.data ?? [];
      const [skills, details] = await Promise.all([
        loadPilotPiSkills(characterId, Date.now()).catch(() => UNKNOWN_PI_SKILLS),
        loadAllColonyDetails(
          characterId,
          planets.map((planet) => planet.planet_id),
          new Map(planets.map((planet) => [planet.planet_id, planet.last_update])),
          LIVE
        ),
      ]);
      const live = [list, ...details.values()].every(({ cached }) => cached?.fromCache === false);
      return { characterId, skills, live };
    },
  });
  return {
    skills: new Map(entries.map(({ characterId, skills }) => [characterId, skills])),
    live: new Set(entries.filter(({ live }) => live).map(({ characterId }) => characterId)),
  };
}

export async function loadPiRosterSnapshot(activeCharacterId: number): Promise<PiRosterSnapshot> {
  const characters = (await db.characters.toArray()).filter(
    (character) => character.characterId !== activeCharacterId
  );
  if (characters.length === 0) return EMPTY_SNAPSHOT;

  const granted = await Promise.all(
    characters.map(async (character) => {
      const token = await db.tokens.get(character.characterId);
      return (token?.scopes ?? []).includes(PLANETS_SCOPE);
    })
  );
  const skipped = characters.filter((_, i) => !granted[i]).map(ref);
  const scoped = characters.filter((_, i) => granted[i]);

  const lists = await readCachedRows<CharacterPlanet[]>(
    scoped.map((character) => character.characterId),
    KEYS.planets
  );

  const notLoaded: RosterCharacter[] = [];
  const noColonies: EmptyRosterCharacter[] = [];
  const withColonies: {
    character: CharacterRecord;
    planets: CharacterPlanet[];
    listFetchedAt: Date;
  }[] = [];
  for (const character of scoped) {
    const list = lists.get(character.characterId);
    if (list === undefined) notLoaded.push(ref(character));
    else if (list.data.length === 0)
      noColonies.push({ ...ref(character), fetchedAt: list.fetchedAt });
    else withColonies.push({ character, planets: list.data, listFetchedAt: list.fetchedAt });
  }

  const colonies: RosterColony[] = [];
  await Promise.all(
    withColonies.map(async ({ character, planets, listFetchedAt }) => {
      const details = await readCachedColonyDetails(
        character.characterId,
        planets.map((planet) => planet.planet_id)
      );
      const oldestFetchedAt = new Date(
        Math.min(
          listFetchedAt.getTime(),
          ...[...details.values()].map((row) => row.fetchedAt.getTime())
        )
      );
      for (const planet of planets) {
        colonies.push({
          characterId: character.characterId,
          characterName: character.name,
          planet,
          detail: details.get(planet.planet_id)?.data ?? null,
          detailFetchedAt: details.get(planet.planet_id)?.fetchedAt,
          oldestFetchedAt,
        });
      }
    })
  );

  return { colonies, skipped, notLoaded, noColonies };
}
