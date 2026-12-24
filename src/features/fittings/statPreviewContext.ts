import { createContext, useContext } from 'react';
import type {
  StatChange as StatChangeValue,
  StatChangeKey,
} from '@/engine/fittings/variationDelta';
import type { FittingStats } from '@/engine/fittings/types';
import type { Section } from './stats/sectionIds';

export type Changes = ReadonlyMap<StatChangeKey, StatChangeValue>;

export const StatPreviewAfterContext = createContext<FittingStats | null>(null);
export const StatPreviewBeforeContext = createContext<FittingStats | null>(null);

export const StatPreviewContext = createContext<Changes | null>(null);

export function useChangedKeys(keys: readonly StatChangeKey[] | undefined): StatChangeValue[] {
  const changes = useContext(StatPreviewContext);
  if (!changes || !keys) return [];
  return keys.flatMap((key) => {
    const change = changes.get(key);
    return change ? [change] : [];
  });
}

const SECTION_KEYS: Partial<Record<Section, readonly StatChangeKey[]>> = {
  exploration: [
    'dataStrength',
    'relicStrength',
    'virusCoherence',
    'utilitySlots',
    'hackingCycle',
    'probeStrength',
    'probeLauncherBonus',
    'probeLauncherCycle',
    'scanStrength',
    'scanTimeCut',
    'deviationCut',
    'cloakRecalibration',
    'warpsCloaked',
  ],
  offense: ['totalDps', 'totalVolley', 'sustainedDps'],
  drones: ['droneDps', 'droneBandwidthUsed', 'droneBandwidthTotal', 'droneCapacity'],
  defense: [
    'ehp',
    'shieldRepair',
    'armorRepair',
    'hullRepair',
    'burstTank',
    'sustainedTank',
    'shieldHp',
    'shieldEmResonance',
    'shieldThermalResonance',
    'shieldKineticResonance',
    'shieldExplosiveResonance',
    'armorHp',
    'armorEmResonance',
    'armorThermalResonance',
    'armorKineticResonance',
    'armorExplosiveResonance',
    'hullHp',
    'hullEmResonance',
    'hullThermalResonance',
    'hullKineticResonance',
    'hullExplosiveResonance',
  ],
  capacitor: ['capacitor', 'capacitorCapacity', 'capacitorRechargeTime', 'capacitorDelta'],
  navigation: ['maxVelocity', 'agility', 'mass', 'warpSpeed'],
  targeting: ['maxTargetRange', 'maxLockedTargets', 'scanResolution', 'signatureRadius'],
  fitting: [
    'cpuUsed',
    'cpuTotal',
    'powergridUsed',
    'powergridTotal',
    'calibrationUsed',
    'calibrationTotal',
  ],
};

const SECTION_EXTRA: Partial<
  Record<Section, (before: FittingStats, after: FittingStats) => boolean>
> = {
  defense: (before, after) => before.tank.passiveShield !== after.tank.passiveShield,
  capacitor: (before, after) =>
    before.capacitorBudget.peakRecharge !== after.capacitorBudget.peakRecharge ||
    before.capacitorBudget.drain !== after.capacitorBudget.drain,
};

export function useSectionPreviewed(id: Section): boolean {
  const keyed = useChangedKeys(SECTION_KEYS[id]).length > 0;
  const before = useContext(StatPreviewBeforeContext);
  const after = useContext(StatPreviewAfterContext);
  const extra = SECTION_EXTRA[id];
  return keyed || (before !== null && after !== null && extra?.(before, after) === true);
}
