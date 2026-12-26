import { useEffect } from 'react';
import { useEndpointsGranted } from '@/app/useGrantedScopes';
import type { EsiEndpointId } from '@/esi/registry';
import { MINUTE_MS } from '@/lib/age';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { readEsiFleet } from './readEsiFleet';
import { onReportReset, useScanReport } from './reportStore';

const FLEET_ENDPOINTS: readonly EsiEndpointId[] = ['getCharacterFleet', 'getFleetMembers'];

let lastRead: { characterId: number; at: number } | null = null;

onReportReset(() => {
  lastRead = null;
});

function isFresh(characterId: number): boolean {
  if (useScanReport.getState().esiFleet.kind === 'boss') return false;
  return lastRead?.characterId === characterId && Date.now() - lastRead.at < MINUTE_MS;
}

export function useEsiFleet(): void {
  const characterId = useActiveCharacter((state) =>
    state.hydrated ? state.activeCharacterId : null
  );
  const granted = useEndpointsGranted(FLEET_ENDPOINTS);
  const localId = useScanReport((state) => state.local?.id);
  const scanId = useScanReport((state) => state.scan?.id);

  useEffect(() => {
    if (lastRead !== null && lastRead.characterId !== characterId) {
      lastRead = null;
      useScanReport.getState().setEsiFleet({ kind: 'none' });
    }
    if (characterId === null || granted !== true) return;
    if (localId === undefined && scanId === undefined) return;
    if (isFresh(characterId)) return;
    const read = { characterId, at: Date.now() };
    lastRead = read;
    void readEsiFleet(characterId).then((fleet) => {
      if (lastRead === read && fleet !== null) useScanReport.getState().setEsiFleet(fleet);
    });
  }, [characterId, granted, localId, scanId]);
}
