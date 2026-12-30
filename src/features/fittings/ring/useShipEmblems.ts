import { useCallback, useState } from 'react';
import { loadPilotProfile } from '@/features/travel/pilotLookup';
import { readLocal, removeLocal, writeLocal } from '@/lib/safeLocalStorage';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useActiveCharacter } from '@/stores/activeCharacter';

const logosKey = (typeId: number) => `shipLogos.${typeId}`;

export function useShipEmblems(typeId: number, unavailable: boolean, listed: boolean) {
  const characterId = useActiveCharacter((state) => state.activeCharacterId);
  const [picked, setPicked] = useState<{ typeId: number; on: boolean } | null>(null);
  const on = picked?.typeId === typeId ? picked.on : readLocal(logosKey(typeId)) !== null;
  const load = useCallback(
    () => (characterId === null ? Promise.resolve(null) : loadPilotProfile(characterId)),
    [characterId]
  );
  const wanted = !unavailable && characterId !== null && (on || listed);
  const profile = useKeyedLoad(wanted ? String(characterId) : null, load).data;
  const ids = profile
    ? { allianceId: profile.allianceId, corporationId: profile.corporationId }
    : null;
  const toggle = () => {
    const next = !on;
    setPicked({ typeId, on: next });
    if (next) writeLocal(logosKey(typeId), '1');
    else removeLocal(logosKey(typeId));
  };
  return { setting: ids && { ...ids, on, onToggle: toggle }, emblems: on ? ids : null };
}
