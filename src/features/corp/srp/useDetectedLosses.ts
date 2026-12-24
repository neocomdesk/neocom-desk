import { useCallback } from 'react';
import { useKeptLoad, useKeyedLoad } from '@/lib/useAsyncLoad';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { useActiveCorporationId } from '../owner';
import { readDetectedLosses } from '../srpOfficerClient';

export function useDetectedLosses() {
  const characterId = useActiveCharacter((s) => (s.hydrated ? s.activeCharacterId : null));
  const corporationId = useActiveCorporationId();
  const key =
    characterId !== null && corporationId !== null ? `${characterId}:${corporationId}` : null;
  const loader = useCallback(async () => {
    return readDetectedLosses(characterId as number, corporationId as number);
  }, [characterId, corporationId]);
  return useKeptLoad(useKeyedLoad(key, loader), key ?? '');
}
