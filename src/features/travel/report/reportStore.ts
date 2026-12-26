import { create } from 'zustand';
import type { FleetMember } from '@/engine/pilotList/fleetPaste';
import type { StoredLocal } from '@/engine/pilotList/localDiff';
import type { DscanPaste, LocalPaste, PilotPaste } from '@/engine/pilotList/parsePilotPaste';
import type { StoredScan } from '@/engine/pilotList/scanCompare';
import type { EsiFleet } from './readEsiFleet';

export type HalfKind = 'local' | 'scan';

export interface SystemFix {
  systemId: number;
  from: 'scan' | 'location' | 'sender';
  near: { name: string; km: number } | null;
}

interface Half {
  id: number;
  at: number;
  system: SystemFix | null | undefined;
}

export interface LocalHalf extends Half {
  paste: LocalPaste;
  previous: StoredLocal | null | undefined;
}

export interface ScanHalf extends Half {
  paste: DscanPaste;
  previous: StoredScan | null | undefined;
}

export interface ReportHalves {
  local: LocalHalf | null;
  scan: ScanHalf | null;
}

export interface Preset {
  at: number;
  system: SystemFix | null;
  previous: null;
}

interface ReportState extends ReportHalves {
  latest: HalfKind | null;
  handledKeys: ReadonlySet<string>;
  fleet: FleetMember[];
  esiFleet: EsiFleet;
  showOwnFleet: boolean;
  add: (paste: PilotPaste, preset?: Preset) => void;
  clear: () => void;
  drop: (kind: HalfKind, id: number) => void;
  markHandled: (key: string) => void;
  setSystem: (kind: HalfKind, id: number, system: SystemFix | null) => void;
  setPreviousLocal: (id: number, previous: StoredLocal | null) => void;
  setPreviousScan: (id: number, previous: StoredScan | null) => void;
  setFleet: (fleet: FleetMember[]) => void;
  setEsiFleet: (fleet: EsiFleet) => void;
  setShowOwnFleet: (show: boolean) => void;
}

let nextId = 0;
const resetters = new Set<() => void>();

export const onReportReset = (reset: () => void) => resetters.add(reset);

const patch = <T extends Half>(half: T | null, id: number, change: Partial<T>): T | null =>
  half?.id === id ? { ...half, ...change } : half;

export const useScanReport = create<ReportState>((set) => ({
  local: null,
  scan: null,
  latest: null,
  handledKeys: new Set(),
  fleet: [],
  esiFleet: { kind: 'none' },
  showOwnFleet: false,
  add: (paste, preset) => {
    const base = {
      id: (nextId += 1),
      at: preset?.at ?? Date.now(),
      system: preset?.system,
      previous: preset === undefined ? undefined : preset.previous,
    };
    set(
      paste.kind === 'local'
        ? { local: { ...base, paste }, latest: 'local' }
        : { scan: { ...base, paste }, latest: 'scan' }
    );
  },
  clear: () => set({ local: null, scan: null, latest: null }),
  drop: (kind, id) =>
    set((state) => {
      if (state[kind]?.id !== id) return {};
      const other: HalfKind = kind === 'local' ? 'scan' : 'local';
      return { [kind]: null, latest: state.latest === kind ? other : state.latest };
    }),
  markHandled: (key) => set((state) => ({ handledKeys: new Set([...state.handledKeys, key]) })),
  setSystem: (kind, id, system) =>
    set((state) =>
      kind === 'local'
        ? { local: patch(state.local, id, { system }) }
        : { scan: patch(state.scan, id, { system }) }
    ),
  setPreviousLocal: (id, previous) =>
    set((state) => ({ local: patch(state.local, id, { previous }) })),
  setPreviousScan: (id, previous) =>
    set((state) => ({ scan: patch(state.scan, id, { previous }) })),
  setFleet: (fleet) => set({ fleet }),
  setEsiFleet: (esiFleet) => set({ esiFleet }),
  setShowOwnFleet: (showOwnFleet) => set({ showOwnFleet }),
}));

const NO_FLEET: readonly FleetMember[] = [];

export function useHiddenFleet(): readonly FleetMember[] {
  return useScanReport((state) => {
    if (state.fleet.length > 0) return state.fleet;
    return state.esiFleet.kind === 'boss' && !state.showOwnFleet
      ? state.esiFleet.members
      : NO_FLEET;
  });
}

export function resetScanReport(): void {
  for (const reset of resetters) reset();
  useScanReport.setState({
    local: null,
    scan: null,
    latest: null,
    handledKeys: new Set(),
    fleet: [],
    esiFleet: { kind: 'none' },
    showOwnFleet: false,
  });
}
