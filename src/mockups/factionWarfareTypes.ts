import type { EmpireFaction } from '@/engine/empireFactions';

export interface FwRow {
  id: number;
  name: string;
  security: number;
  region: string;
  faction: EmpireFaction;
  contested: number;
  zone: 'front' | 'command' | 'rear';
  change: number;
}

export interface InsurgencySystem {
  id: number;
  name: string;
  security: number;
  corruption: number;
  corruptionPercent: number;
  suppression: number;
  suppressionPercent: number;
}

export interface InsurgencyRow {
  pirate: 'guristas' | 'angel';
  base: string;
  corrupted: number;
  corruptionNeeded: number;
  suppressed: number;
  suppressionNeeded: number;
  systems: readonly InsurgencySystem[];
}
