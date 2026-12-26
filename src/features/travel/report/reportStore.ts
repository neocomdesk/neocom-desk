import { create } from 'zustand';
import type { FleetMember } from '@/engine/pilotList/fleetPaste';
import type { PilotPaste } from '@/engine/pilotList/parsePilotPaste';
import type { StoredScan } from '@/engine/pilotList/scanCompare';

export type LocalPaste = Extract<PilotPaste, { kind: 'local' }>;
export type DscanPaste = Extract<PilotPaste, { kind: 'dscan' }>;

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
  previous: string[] | null | undefined;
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
  system: SystemFix | null | undefined;
  previous: null;
}

interface ReportState extends ReportHalves {
  latest: PilotPaste['kind'] | null;
  handledKeys: ReadonlySet<string>;
  fleet: FleetMember[];
  add: (paste: PilotPaste, preset?: Preset) => void;
  clear: () => void;
  markHandled: (key: string) => void;
  settle: (kind: PilotPaste['kind'], id: number, system: SystemFix | null) => void;
  setPrevious: (kind: PilotPaste['kind'], id: number, previous: never) => void;
  setFleet: (fleet: FleetMember[]) => void;
}

let nextId = 0;

export const useScanReport = create<ReportState>((set) => ({
  local: null,
  scan: null,
  latest: null,
  handledKeys: new Set(),
  fleet: [],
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
        : { scan: { ...base, paste }, latest: 'dscan' }
    );
  },
  clear: () => set({ local: null, scan: null, latest: null }),
  markHandled: (key) => set((state) => ({ handledKeys: new Set([...state.handledKeys, key]) })),
  settle: (kind, id, system) =>
    set((state) => {
      const key = kind === 'local' ? 'local' : 'scan';
      const otherKey = kind === 'local' ? 'scan' : 'local';
      const half = state[key];
      if (half === null || half.id !== id) return {};
      const next: ReportHalves = { local: state.local, scan: state.scan };
      next[key] = { ...half, system } as never;
      const other = state[otherKey];
      if (other?.system != null && system !== null && other.system.systemId !== system.systemId) {
        next[other.id < id ? otherKey : key] = null;
      }
      return next;
    }),
  setPrevious: (kind, id, previous) =>
    set((state) => {
      const key = kind === 'local' ? 'local' : 'scan';
      const half = state[key];
      return half === null || half.id !== id ? {} : ({ [key]: { ...half, previous } } as never);
    }),
  setFleet: (fleet) => set({ fleet }),
}));

export function resetScanReport(): void {
  useScanReport.setState({
    local: null,
    scan: null,
    latest: null,
    handledKeys: new Set(),
    fleet: [],
  });
}
