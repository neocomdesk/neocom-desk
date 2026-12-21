import { useCallback } from 'react';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { useActiveCorporationId } from '../owner';
import { verifySrpOfficer } from '../srpClient';
import { readDetectedLosses } from '../srpOfficerClient';

export function useDetectedLosses() {
  const characterId = useActiveCharacter((s) => (s.hydrated ? s.activeCharacterId : null));
  const corporationId = useActiveCorporationId();
  const key =
    characterId !== null && corporationId !== null ? `${characterId}:${corporationId}` : null;
  const loader = useCallback(async () => {
    if (characterId === null || corporationId === null) return [];
    await verifySrpOfficer(characterId, corporationId);
    return readDetectedLosses(characterId, corporationId);
  }, [characterId, corporationId]);
  return useKeyedLoad(key, loader);
}
