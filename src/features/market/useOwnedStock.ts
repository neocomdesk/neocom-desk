import { useMemo } from 'react';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import type { AppraisalOwnedPref } from './appraisalOwnedPref';
import {
  countOwned,
  loadOwnedLocations,
  ownedSelection,
  type OwnedSystem,
  type SystemPick,
} from './ownedScope';

export interface OwnedStock {
  owned: ReadonlyMap<number, number> | null;
  spare: ReadonlyMap<number, number> | null;
  failed: boolean;
  selection: SystemPick;
  systems: readonly OwnedSystem[];
  unavailable: readonly string[];
  retry: () => void;
}

const NO_SYSTEMS: readonly OwnedSystem[] = [];
const NO_NAMES: readonly string[] = [];
const NO_PLACES: ReadonlyMap<number, number> = new Map();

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
    failed:
      load.status === 'failed' ||
      (locations?.lists.length === 0 && (locations.unavailable?.length ?? 0) > 0),
    selection,
    systems: locations?.systems ?? NO_SYSTEMS,
    unavailable: locations?.unavailable ?? NO_NAMES,
    retry: load.retry,
  };
}
