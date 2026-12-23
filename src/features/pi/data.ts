import {
  getCharacterPlanets,
  getCharacterPlanet,
  type CharacterPlanet,
  type CharacterPlanetDetail,
} from '@/esi/endpoints';
import { EsiError } from '@/esi/client';
import {
  conditionalFetch,
  loadWithCacheStatus,
  readCachedPairs,
  STALE_AFTER,
  type CachedResult,
  type StatusResult,
} from '@/esi/cache';
import { mapWithConcurrencyLimit } from '@/lib/concurrency';

const LIST_KEY = 'planets';
const DETAIL_CONCURRENCY = 3;
const SETTLE_MS = 2 * STALE_AFTER.default;

function readSettled(
  row: CachedResult<CharacterPlanetDetail>,
  changedAt: string | undefined
): boolean {
  return (
    row.expiresAt !== undefined &&
    row.expiresAt.getTime() - Date.parse(changedAt ?? '') >= SETTLE_MS &&
    Date.now() - row.fetchedAt.getTime() < STALE_AFTER.static
  );
}

function detailKey(planetId: number): string {
  return `planet:${planetId}`;
}

export const KEYS = { planets: LIST_KEY, planetDetail: detailKey } as const;

const PLANETS_AUTH_POLICY = {
  detectAuthFailure: (err: unknown) => err instanceof EsiError && err.status === 403,
  skipCacheOnAuthFailure: true,
};

export function loadCharacterPlanets(
  characterId: number,
  { longGrace }: { longGrace?: boolean } = {}
): Promise<StatusResult<CharacterPlanet[]>> {
  const { fetchLive, conditional } = conditionalFetch((options) =>
    getCharacterPlanets(characterId, options)
  );
  return loadWithCacheStatus(characterId, LIST_KEY, fetchLive, {
    ...PLANETS_AUTH_POLICY,
    conditional,
    reportFetchFailure: true,
    longGrace,
    authFailureEndpoint: 'getCharacterPlanets',
  });
}

export function loadPlanetDetail(
  characterId: number,
  planetId: number,
  { longGrace }: { longGrace?: boolean } = {}
): Promise<StatusResult<CharacterPlanetDetail>> {
  const { fetchLive, conditional } = conditionalFetch((options) =>
    getCharacterPlanet(characterId, planetId, options)
  );
  return loadWithCacheStatus(characterId, detailKey(planetId), fetchLive, {
    ...PLANETS_AUTH_POLICY,
    conditional,
    longGrace,
  });
}

export async function readColonyDetailsByCharacter(
  planetIdsByCharacter: ReadonlyMap<number, readonly number[]>
): Promise<Map<number, Map<number, CachedResult<CharacterPlanetDetail>>>> {
  const wanted = [...planetIdsByCharacter].flatMap(([characterId, planetIds]) =>
    planetIds.map((planetId) => ({ characterId, planetId }))
  );
  const rows = await readCachedPairs<CharacterPlanetDetail>(
    wanted.map(({ characterId, planetId }) => [characterId, detailKey(planetId)])
  );
  const found = new Map(
    [...planetIdsByCharacter.keys()].map(
      (characterId) =>
        [characterId, new Map<number, CachedResult<CharacterPlanetDetail>>()] as const
    )
  );
  wanted.forEach(({ characterId, planetId }, i) => {
    const row = rows[i];
    if (row) found.get(characterId)!.set(planetId, row);
  });
  return found;
}

export async function readCachedColonyDetails(
  characterId: number,
  planetIds: readonly number[]
): Promise<Map<number, CachedResult<CharacterPlanetDetail>>> {
  const found = await readColonyDetailsByCharacter(new Map([[characterId, planetIds]]));
  return found.get(characterId)!;
}

export async function loadAllColonyDetails(
  characterId: number,
  planetIds: readonly number[],
  unchangedSince?: ReadonlyMap<number, string>,
  options?: { longGrace?: boolean }
): Promise<Map<number, StatusResult<CharacterPlanetDetail>>> {
  const settled = unchangedSince
    ? await readCachedColonyDetails(characterId, planetIds)
    : undefined;
  const results = new Map<number, StatusResult<CharacterPlanetDetail>>();
  await mapWithConcurrencyLimit(planetIds, DETAIL_CONCURRENCY, async (planetId) => {
    const row = settled?.get(planetId);
    results.set(
      planetId,
      row && readSettled(row, unchangedSince?.get(planetId))
        ? { cached: row, needsReauth: false }
        : await loadPlanetDetail(characterId, planetId, options)
    );
  });
  return results;
}
