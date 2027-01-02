import { useCallback, useMemo } from 'react';
import { STALE_AFTER } from '@/esi/cache';
import { sovHolders } from '@/engine/corp/sovereignty';
import {
  usableBridges,
  type AnsiblexGate,
  type AnsiblexHop,
  type BridgePilot,
} from '@/engine/route/ansiblex';
import { loadGlobalCached } from '@/esi/globalCache';
import { getSovereigntySystems } from '@/esi/endpoints';
import { resolveCurrentAffiliations } from '@/features/character/affiliations';
import { useKeptWhileRereading, useWindowedLoad } from '@/lib/useAsyncLoad';
import { useActiveCharacter } from '@/stores/activeCharacter';

async function loadSovHolders(): Promise<ReadonlyMap<number, number | null>> {
  const sov = await loadGlobalCached('sovereignty-systems', getSovereigntySystems);
  return sovHolders(sov.data.solar_systems);
}

async function loadAllianceOf(characterId: number): Promise<number | null> {
  const affiliation = (await resolveCurrentAffiliations([characterId])).get(characterId);
  if (affiliation === undefined) throw new Error(`affiliation of ${characterId} unavailable`);
  return affiliation.alliance_id ?? null;
}

const UNKNOWN_PILOT: BridgePilot = { allianceId: undefined, holders: null };

async function loadBridgePilot(characterId: number): Promise<BridgePilot> {
  const holdersRead = loadSovHolders().catch(() => null);
  const allianceId = await loadAllianceOf(characterId);
  const holders = await holdersRead;
  if (allianceId !== null && holders === null) throw new Error('sovereignty unavailable');
  return { allianceId, holders };
}

export function useBridgePilot(needed: boolean): BridgePilot {
  const characterId = useActiveCharacter((s) => (s.hydrated ? s.activeCharacterId : null));
  const wanted = needed ? characterId : null;
  const load = useCallback(
    () => (wanted === null ? Promise.resolve(UNKNOWN_PILOT) : loadBridgePilot(wanted)),
    [wanted]
  );
  const key = wanted === null ? null : `bridge-pilot:${wanted}`;
  const pilot = useKeptWhileRereading(useWindowedLoad(key, load, STALE_AFTER.default), key ?? '');
  return pilot.data ?? UNKNOWN_PILOT;
}

export function useBridgeHops(
  gates: readonly AnsiblexGate[] | null,
  shipGroupId: number | null = null
): AnsiblexHop[] | null {
  const pilot = useBridgePilot(gates !== null && gates.length > 0);
  return useMemo(
    () => (gates === null ? null : usableBridges(gates, { ...pilot, shipGroupId })),
    [gates, pilot, shipGroupId]
  );
}

export async function loadBridgeHops(
  gates: readonly AnsiblexGate[],
  characterId: number | null
): Promise<AnsiblexHop[]> {
  const pilot =
    characterId === null || gates.length === 0
      ? UNKNOWN_PILOT
      : await loadBridgePilot(characterId).catch(() => UNKNOWN_PILOT);
  return usableBridges(gates, pilot);
}
