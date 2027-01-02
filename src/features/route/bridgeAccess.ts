import { useCallback, useMemo } from 'react';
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
import { useKeyedLoad } from '@/lib/useAsyncLoad';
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

export function useBridgePilot(needed: boolean): BridgePilot {
  const characterId = useActiveCharacter((s) => (s.hydrated ? s.activeCharacterId : null));
  const wanted = needed && characterId !== null;
  const alliance = useKeyedLoad(
    wanted ? `alliance:${characterId}` : null,
    useCallback(() => loadAllianceOf(characterId as number), [characterId])
  );
  const sov = useKeyedLoad(wanted ? 'sov' : null, loadSovHolders);
  const allianceId = alliance.data;
  const holders = sov.data ?? null;
  return useMemo(() => ({ allianceId, holders }), [allianceId, holders]);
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
  if (gates.length === 0 || characterId === null) {
    return usableBridges(gates, { allianceId: undefined, holders: null });
  }
  const [allianceId, holders] = await Promise.all([
    loadAllianceOf(characterId).catch(() => undefined),
    loadSovHolders().catch(() => null),
  ]);
  return usableBridges(gates, { allianceId, holders });
}
