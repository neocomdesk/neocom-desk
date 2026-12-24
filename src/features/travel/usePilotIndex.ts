import { useCallback, useMemo } from 'react';
import {
  activeWeek,
  corpmatesFit,
  ownFit,
  shipsUsed,
  type LikelyFit,
  type ShipUse,
} from '@/engine/pilotList/shipUse';
import { isNpcCorporationId } from '@/esi/entityIds';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { loadFittingSlots } from '@/sde/loadSde';
import { readKillIndex } from './killIndex';

export const HULLS_SHOWN = 5;

export interface ShipUseRow extends ShipUse {
  fit: LikelyFit | null;
}

export interface PilotIndexView {
  ships: ShipUseRow[];
  weekHours: number[][] | null;
  from: string;
  through: string;
  missingDays: number;
}

export type PilotIndexState = 'loading' | PilotIndexView | null;

const neverLost = (ship: ShipUse): boolean => ship.losses === 0;

export function usePilotIndex(characterId: number, corporationId: number): PilotIndexState {
  const loadIndex = useCallback(async () => {
    const [index, slots] = await Promise.all([
      readKillIndex('pilots', characterId),
      loadFittingSlots(),
    ]);
    if (index === null) return null;
    const { entry, from, through, missing } = index;
    const isModule = (typeId: number) => typeId in slots;
    const weekHours = activeWeek(entry);
    const view: PilotIndexView = {
      ships: shipsUsed(entry)
        .slice(0, HULLS_SHOWN)
        .map((ship) => ({ ...ship, fit: ownFit(entry, ship.shipTypeId, isModule) })),
      weekHours: weekHours.flat().some((count) => count > 0) ? weekHours : null,
      from,
      through,
      missingDays: missing.length,
    };
    return { view, entry, isModule };
  }, [characterId]);
  const load = useKeyedLoad(String(characterId), loadIndex);
  const read = load.data ?? null;

  const wantsCorpmates =
    read !== null && read.view.ships.some(neverLost) && !isNpcCorporationId(corporationId);
  const loadCorporation = useCallback(
    () => readKillIndex('corporations', corporationId),
    [corporationId]
  );
  const corporation =
    useKeyedLoad(wantsCorpmates ? String(corporationId) : null, loadCorporation).data ?? null;

  const view = useMemo(() => {
    if (read === null || corporation === null) return read?.view ?? null;
    const { losses } = corporation.entry;
    return {
      ...read.view,
      ships: read.view.ships.map((ship) =>
        neverLost(ship)
          ? {
              ...ship,
              fit: corpmatesFit(read.entry, losses, characterId, ship.shipTypeId, read.isModule),
            }
          : ship
      ),
    };
  }, [read, corporation, characterId]);

  return load.status === 'loading' ? 'loading' : view;
}
