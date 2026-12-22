import { ownedAnywhere, ownedAtPlaces, ownedPlaces } from '@/engine/market/appraisalOwned';
import { loadAllCharactersAssets } from '@/features/assets/assets';
import { loadRegionName } from '@/features/places';
import { resolvePlace } from '@/features/places/resolve';
import { TRADE_HUBS } from '@/market/hubs';
import { lookupSolarSystem } from '@/sde/solarSystems';
import type { Translate } from '@/lib/translate';
import type { AppraisalOwnedPref } from './appraisalOwnedPref';

export const UNKNOWN_SYSTEM_ID = 0;
const UNMAPPED_SYSTEM_ID = -1;

export type SystemPick = 'all' | ReadonlySet<number>;

export interface OwnedSystem {
  id: number;
  name: string | null;
  regionName: string | null;
}

export interface OwnedLocations {
  lists: Awaited<ReturnType<typeof loadAllCharactersAssets>>['entries'][number]['assets'][];
  placeSystems: ReadonlyMap<number, number>;
  systems: readonly OwnedSystem[];
  unavailable?: readonly string[];
}

function hubSystemId(stationId: number): number | undefined {
  return TRADE_HUBS.find((hub) => hub.stationId === stationId)?.systemId;
}

async function describeSystem(id: number): Promise<OwnedSystem> {
  const entry = await lookupSolarSystem(id);
  const regionName = entry ? await loadRegionName(entry.regionId) : null;
  return { id, name: entry?.name ?? null, regionName };
}

export async function loadOwnedLocations(): Promise<OwnedLocations> {
  const { entries, skipped } = await loadAllCharactersAssets();
  const lists = entries.map((entry) => entry.assets);
  const placeSystems = new Map<number, number>();
  await Promise.all(
    ownedPlaces(lists).map(async (place) => {
      const holder = entries.find((entry) =>
        entry.assets.some((a) => a.location_id === place.id)
      )?.characterId;
      const { systemId } = await resolvePlace(
        { locationId: place.id, kind: place.kind, characterId: holder ?? null },
        undefined,
        { name: false, settle: true }
      );
      placeSystems.set(place.id, hubSystemId(place.id) ?? systemId ?? UNKNOWN_SYSTEM_ID);
    })
  );
  const systems = await Promise.all([...new Set(placeSystems.values())].map(describeSystem));
  const unavailable = [...skipped, ...entries.filter((entry) => entry.truncated)].map(
    (character) => character.name
  );
  return { lists, placeSystems, systems, unavailable };
}

export function ownedSelection(
  pref: AppraisalOwnedPref,
  placeSystems: ReadonlyMap<number, number>,
  hubStationId: number
): SystemPick {
  if (pref.systems === 'all') return 'all';
  if (pref.systems) return new Set(pref.systems);
  const stationId = pref.stationId ?? hubStationId;
  const systemId = hubSystemId(stationId) ?? placeSystems.get(stationId) ?? UNMAPPED_SYSTEM_ID;
  return new Set([systemId]);
}

function placeIdsIn(
  placeSystems: ReadonlyMap<number, number>,
  systemIds: ReadonlySet<number>
): Set<number> {
  return new Set(
    [...placeSystems].filter(([, system]) => systemIds.has(system)).map(([place]) => place)
  );
}

export function countOwned(
  { lists, placeSystems }: OwnedLocations,
  selection: SystemPick,
  includeShips: boolean
): Map<number, number> {
  return selection === 'all'
    ? ownedAnywhere(lists, { includeShips })
    : ownedAtPlaces(lists, placeIdsIn(placeSystems, selection), { includeShips });
}

export function toggleIds(
  available: readonly number[],
  pick: SystemPick,
  ids: readonly number[]
): number[] {
  const next = new Set(pick === 'all' ? available : [...pick].filter((id) => id >= 0));
  const untick = ids.every((id) => next.has(id));
  for (const id of ids) {
    if (untick) next.delete(id);
    else next.add(id);
  }
  return [...next];
}

export function systemLabel(id: number, systems: readonly OwnedSystem[], t: Translate): string {
  if (id === UNKNOWN_SYSTEM_ID) return t('market.appraisal.ownedSystems.unknown');
  const name =
    systems.find((system) => system.id === id)?.name ??
    TRADE_HUBS.find((hub) => hub.systemId === id)?.systemName;
  return name ?? t('market.appraisal.ownedSystems.count', { count: 1 });
}

export function ownedScopeLabel(
  pick: SystemPick,
  systems: readonly OwnedSystem[],
  t: Translate
): string {
  if (pick === 'all') return t('market.appraisal.minusOwnedEverywhere');
  const listed = systems.filter((system) => pick.has(system.id));
  if (listed.length === 1) return systemLabel(listed[0].id, systems, t);
  const [only] = pick;
  if (listed.length === 0 && pick.size === 1) {
    const hub = TRADE_HUBS.find((candidate) => candidate.systemId === only);
    if (hub) return hub.systemName;
    if (systems.length === 0) return systemLabel(only, systems, t);
  }
  const count = systems.length === 0 ? pick.size : listed.length;
  return count === 0
    ? t('market.appraisal.ownedSystems.none')
    : t('market.appraisal.ownedSystems.count', { count });
}
