import { useMemo } from 'react';
import { ownedAnywhere, ownedAtPlaces } from '@/engine/market/appraisalOwned';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import type { AppraisalOwnedPref } from './appraisalOwnedPref';
import {
  loadOwnedLocations,
  ownedSelection,
  placeIdsIn,
  type OwnedLocations,
  type OwnedSystem,
  type SystemPick,
} from './ownedScope';

export interface OwnedStock {
  owned: ReadonlyMap<number, number> | null;
  spare: ReadonlyMap<number, number> | null;
  failed: boolean;
  selection: SystemPick;
  systems: readonly OwnedSystem[];
}

const NO_SYSTEMS: readonly OwnedSystem[] = [];
const NO_PLACES: ReadonlyMap<number, number> = new Map();

export function countOwned(
  { lists, placeSystems }: OwnedLocations,
  selection: SystemPick,
  includeShips: boolean
): Map<number, number> {
  return selection === 'all'
    ? ownedAnywhere(lists, { includeShips })
    : ownedAtPlaces(lists, placeIdsIn(placeSystems, selection), { includeShips });
}

export function useOwnedStock(
  enabled: boolean,
  pref: AppraisalOwnedPref,
  hubStationId: number
): OwnedStock {
  const load = useKeyedLoad(enabled ? 'owned' : null, loadOwnedLocations);
  const locations = load.data;
  const selection = useMemo(
    () => ownedSelection(pref, locations?.placeSystems ?? NO_PLACES, hubStationId),
    [pref, locations, hubStationId]
  );
  const counts = useMemo(() => {
    if (!locations) return null;
    const spare = countOwned(locations, selection, false);
    return {
      spare,
      owned: pref.includeShips ? countOwned(locations, selection, true) : spare,
    };
  }, [locations, selection, pref.includeShips]);

  return {
    owned: counts?.owned ?? null,
    spare: counts?.spare ?? null,
    failed: load.status === 'failed',
    selection,
    systems: locations?.systems ?? NO_SYSTEMS,
  };
}
