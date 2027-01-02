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
import { useWindowedLoad } from '@/lib/useAsyncLoad';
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

async function loadBridgePilot(characterId: number | null): Promise<BridgePilot> {
  if (characterId === null) return UNKNOWN_PILOT;
  const [allianceId, holders] = await Promise.all([
    loadAllianceOf(characterId).catch(() => undefined),
    loadSovHolders().catch(() => null),
  ]);
  return { allianceId, holders };
}

export function useBridgePilot(needed: boolean): BridgePilot {
  const characterId = useActiveCharacter((s) => (s.hydrated ? s.activeCharacterId : null));
  const wanted = needed ? characterId : null;
  const load = useCallback(() => loadBridgePilot(wanted), [wanted]);
  const pilot = useWindowedLoad(
    wanted === null ? null : `bridge-pilot:${wanted}`,
    load,
    STALE_AFTER.default
  );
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
  return usableBridges(gates, await loadBridgePilot(gates.length > 0 ? characterId : null));
}
