import { useCallback, useEffect, useMemo, useState } from 'react';
import { createSyncedSetting } from '@/lib/useSyncedSetting';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { loadStationTax, type StationTax } from './stationTax';
import { useOreRefiningStructureRate } from '@/features/assets/oreDecision/refiningFacility';
import { resolveRefiningSetup, type RefiningSetup } from '@/engine/industry/refiningSetup';

export const REPROCESSING_TAX_RATE_KEY = 'sync.reprocessingTaxRate';

export const useReprocessingTaxRate = createSyncedSetting<number>({
  key: REPROCESSING_TAX_RATE_KEY,
  defaultValue: 0,
  parse: (raw) =>
    typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 && raw <= 1 ? raw : null,
});

export const REPROCESSING_TAX_SOURCE_KEY = 'sync.reprocessingTaxSource';
export const REPROCESSING_TAX_STATION_KEY = 'sync.reprocessingTaxStationId';

export type ReprocessingTaxSource = 'manual' | 'station';

export const useReprocessingTaxSource = createSyncedSetting<ReprocessingTaxSource>({
  key: REPROCESSING_TAX_SOURCE_KEY,
  defaultValue: 'manual',
  parse: (raw) => (raw === 'manual' || raw === 'station' ? raw : null),
});

export const useReprocessingTaxStation = createSyncedSetting<number>({
  key: REPROCESSING_TAX_STATION_KEY,
  defaultValue: 0,
  parse: (raw) => (typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 ? raw : null),
});

export interface RefiningSetupControls {
  setup: RefiningSetup;
  hydrated: boolean;
  setYieldRate: (fraction: number) => Promise<void>;
  setTaxRate: (fraction: number) => Promise<void>;
  manualTaxRate: number;
  taxSource: ReprocessingTaxSource;
  setTaxSource: (source: ReprocessingTaxSource) => Promise<void>;
  pinnedStationId: number;
  setPinnedStationId: (stationId: number) => Promise<void>;
  stationTax: StationTax | null | undefined;
}

export function useRefiningSetup(): RefiningSetupControls {
  const yieldRate = useOreRefiningStructureRate((s) => s.value);
  const yieldHydrated = useOreRefiningStructureRate((s) => s.hydrated);
  const setYieldRate = useOreRefiningStructureRate((s) => s.setValue);
  const taxRate = useReprocessingTaxRate((s) => s.value);
  const taxHydrated = useReprocessingTaxRate((s) => s.hydrated);
  const setManualTaxRate = useReprocessingTaxRate((s) => s.setValue);
  const taxSource = useReprocessingTaxSource((s) => s.value);
  const sourceHydrated = useReprocessingTaxSource((s) => s.hydrated);
  const setTaxSource = useReprocessingTaxSource((s) => s.setValue);
  const pinnedStationId = useReprocessingTaxStation((s) => s.value);
  const stationHydrated = useReprocessingTaxStation((s) => s.hydrated);
  const setPinnedStationId = useReprocessingTaxStation((s) => s.setValue);
  const characterId = useActiveCharacter((s) => s.activeCharacterId);

  useEffect(() => {
    void useOreRefiningStructureRate.getState().hydrate();
    void useReprocessingTaxRate.getState().hydrate();
    void useReprocessingTaxSource.getState().hydrate();
    void useReprocessingTaxStation.getState().hydrate();
  }, []);

  const stored = yieldHydrated && taxHydrated && sourceHydrated && stationHydrated;
  const load = useCallback(
    () => loadStationTax(characterId, pinnedStationId),
    [characterId, pinnedStationId]
  );
  const read = useKeyedLoad(
    stored && taxSource === 'station' ? `${characterId}:${pinnedStationId}` : null,
    load
  );
  const stationTax = read.status === 'failed' ? null : read.data;
  const ready = stored && (taxSource === 'manual' || stationTax !== undefined);
  const [wasReady, setWasReady] = useState(false);
  if (ready && !wasReady) setWasReady(true);

  const setTaxRate = useCallback(
    async (fraction: number) => {
      await setManualTaxRate(fraction);
      await setTaxSource('manual');
    },
    [setManualTaxRate, setTaxSource]
  );

  const effectiveTaxRate = taxSource === 'station' && stationTax ? stationTax.taxRate : taxRate;
  const setup = useMemo(
    () => resolveRefiningSetup({ yieldRate, taxRate: effectiveTaxRate }),
    [yieldRate, effectiveTaxRate]
  );
  return {
    setup,
    hydrated: ready || wasReady,
    setYieldRate,
    setTaxRate,
    manualTaxRate: taxRate,
    taxSource,
    setTaxSource,
    pinnedStationId,
    setPinnedStationId,
    stationTax,
  };
}
