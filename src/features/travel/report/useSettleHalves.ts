import { useEffect } from 'react';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { useScanReport } from './reportStore';
import { settleHalves } from './settling';

export function useSettleHalves(): void {
  const local = useScanReport((state) => state.local);
  const scan = useScanReport((state) => state.scan);
  const characterId = useActiveCharacter((state) => state.activeCharacterId);
  useEffect(() => settleHalves(characterId), [local, scan, characterId]);
}
