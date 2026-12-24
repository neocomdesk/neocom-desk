import { useCallback, useMemo } from 'react';
import {
  BATTLE_ANCHOR_REACH_MS,
  battleGroupId,
  buildBattle,
  findBattle,
  findSides,
  type Battle,
} from '@/engine/losses/battle';
import type { RecentKill } from '@/engine/route/recentKills';
import { resolveNames } from '@/features/character/names';
import { loadRegionName } from '@/features/places';
import { DAY_MS, HOUR_MS, MINUTE_MS } from '@/lib/age';
import { NO_NAMES } from '@/lib/emptyCollections';
import { idSetKey } from '@/lib/idSetKey';
import { useTicker } from '@/lib/ticker';
import { useKeptLoad, useKeyedLoad, useWindowedLoad, type AsyncLoad } from '@/lib/useAsyncLoad';
import { fetchRelatedKills } from '@/lib/zkillboardRelated';
import type { SolarSystemEntry } from '@/sde/marketTypes';
import { lookupSolarSystemByName } from '@/sde/solarSystems';
import { readStoredKillsBetween } from '../killStore';

const REACH_MS = 6 * HOUR_MS;
const REFRESH_MS = 5 * MINUTE_MS;
const STILL_GOING_MS = 30 * MINUTE_MS;

export type BattlePlace = SolarSystemEntry & { region: string | null };
export type BattleSides = readonly (readonly number[])[];

export interface BattleReportData {
  battle: Battle;
  original: number[][];
  edited: BattleSides | null;
  names: ReadonlyMap<number, string>;
  readAt: number | null;
  stillGoing: boolean;
}

export type BattleLoad =
  | { status: 'loading' | 'unknownSystem' | 'notFound' }
  | { status: 'failed'; retry: () => void }
  | { status: 'ready'; report: BattleReportData };

interface BattleKills {
  kills: RecentKill[];
  readAt: number | null;
}

export async function readBattleKills(
  system: Pick<SolarSystemEntry, 'id' | 'regionId'>,
  at: number,
  find: (kills: readonly RecentKill[]) => RecentKill[] = (kills) => findBattle(kills, at)
): Promise<BattleKills> {
  const now = Date.now();
  if (at > now + BATTLE_ANCHOR_REACH_MS) return { kills: [], readAt: null };
  const stored = await readStoredKillsBetween(system, at - REACH_MS, at + REACH_MS, now);
  const found = find(stored?.kills ?? []);
  if (stored !== null && found.length > 0) return { kills: found, readAt: stored.readAt };
  const related = await fetchRelatedKills(system.id, at);
  if (related === null) throw new Error('No kill source answered');
  return { kills: find(related), readAt: null };
}

function useKeptWhileRereading<T>(load: AsyncLoad<T>, scope: string): AsyncLoad<T> {
  const kept = useKeptLoad<T>(
    load.status === 'failed' ? { status: 'loading', data: undefined, retry: load.retry } : load,
    scope
  );
  return kept.status === 'ready' ? kept : load;
}

function namedIds(kills: readonly RecentKill[]): number[] {
  return kills.flatMap(({ victim, attackers }) =>
    [victim?.characterId, battleGroupId(victim), ...attackers.map(battleGroupId)].filter(
      (id): id is number => id != null
    )
  );
}

export function useBattle(
  systemName: string,
  at: number,
  chosen: BattleSides | null
): { place: BattlePlace | null; load: BattleLoad } {
  const loadPlace = useCallback(async (): Promise<BattlePlace | null> => {
    const system = await lookupSolarSystemByName(systemName);
    if (system === undefined) throw new Error('Solar systems unavailable');
    return system && { ...system, region: await loadRegionName(system.regionId) };
  }, [systemName]);
  const placeLoad = useKeyedLoad(systemName, loadPlace);
  const place = placeLoad.data ?? null;

  const now = useTicker(MINUTE_MS);
  const key = place === null ? null : `${place.id}:${at}`;
  const loadKills = useCallback(
    async (): Promise<BattleKills> =>
      place === null ? { kills: [], readAt: null } : readBattleKills(place, at),
    [place, at]
  );
  const recent = now - at < REACH_MS;
  const killsLoad = useKeptWhileRereading(
    useWindowedLoad(key, loadKills, recent ? REFRESH_MS : DAY_MS),
    key ?? ''
  );
  const kills = killsLoad.data?.kills;

  const idKey = useMemo(() => idSetKey(namedIds(kills ?? [])), [kills]);
  const loadNames = useCallback(() => resolveNames(idKey.split(',').map(Number)), [idKey]);
  const namesLoad = useKeptLoad(useKeyedLoad(idKey === '' ? null : idKey, loadNames), key ?? '');

  const original = useMemo(() => findSides(kills ?? []), [kills]);
  const custom = useMemo(
    () => (chosen === null ? null : buildBattle(kills ?? [], chosen)),
    [kills, chosen]
  );
  const edited = custom !== null && custom.sides.length > 0 ? chosen : null;
  const worked = useMemo(() => buildBattle(kills ?? [], original), [kills, original]);
  const battle = edited === null ? worked : custom;

  const status = (): BattleLoad => {
    if (placeLoad.status === 'failed') return { status: 'failed', retry: placeLoad.retry };
    if (placeLoad.status === 'ready' && place === null) return { status: 'unknownSystem' };
    if (killsLoad.status === 'failed') return { status: 'failed', retry: killsLoad.retry };
    if (killsLoad.status !== 'ready') return { status: 'loading' };
    if (battle === null) return { status: 'notFound' };
    if (namesLoad.status === 'loading') return { status: 'loading' };
    return {
      status: 'ready',
      report: {
        battle,
        original,
        edited,
        names: namesLoad.data ?? NO_NAMES,
        readAt: killsLoad.data.readAt,
        stillGoing: now - battle.to < STILL_GOING_MS,
      },
    };
  };
  return { place, load: status() };
}
