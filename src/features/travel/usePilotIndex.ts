import { useCallback, useMemo } from 'react';
import { activeWeek, corpmateFits, shipsUsed, type ShipUse } from '@/engine/pilotList/shipUse';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { loadFittingSlots } from '@/sde/loadSde';
import { readKillIndex, type KillIndexRead } from './killIndex';

export const HULLS_SHOWN = 5;

export interface PilotIndexView {
  ships: ShipUse[];
  weekHours: number[][] | null;
  from: string;
  through: string;
  missingDays: number;
}

export type PilotIndexState = 'loading' | PilotIndexView | null;

interface PilotIndexRead {
  index: KillIndexRead;
  isModule: (typeId: number) => boolean;
}

export function usePilotIndex(characterId: number, corporationId: number): PilotIndexState {
  const loadIndex = useCallback(async (): Promise<PilotIndexRead | null> => {
    const [index, slots] = await Promise.all([
      readKillIndex('pilots', characterId),
      loadFittingSlots(),
    ]);
    return index && { index, isModule: (typeId) => typeId in slots };
  }, [characterId]);
  const load = useKeyedLoad(String(characterId), loadIndex);
  const read = load.data ?? null;

  const own = useMemo(
    () => read && shipsUsed(read.index.entry, read.isModule).slice(0, HULLS_SHOWN),
    [read]
  );
  const wantsCorpmates = own?.some((ship) => ship.fit === null && ship.kills > 0) ?? false;
  const loadCorporation = useCallback(
    () => readKillIndex('corporations', corporationId),
    [corporationId]
  );
  const corporation =
    useKeyedLoad(wantsCorpmates ? String(corporationId) : null, loadCorporation).data ?? null;

  const view = useMemo<PilotIndexView | null>(() => {
    if (read === null || own === null) return null;
    const { entry, from, through, missing } = read.index;
    const fits =
      corporation && corpmateFits(entry, corporation.entry.losses, characterId, read.isModule);
    const weekHours = activeWeek(entry);
    return {
      ships: own.map((ship) => ({ ...ship, fit: ship.fit ?? fits?.get(ship.shipTypeId) ?? null })),
      weekHours: weekHours.flat().some((count) => count > 0) ? weekHours : null,
      from,
      through,
      missingDays: missing.length,
    };
  }, [read, own, corporation, characterId]);

  return load.status === 'loading' ? 'loading' : view;
}
