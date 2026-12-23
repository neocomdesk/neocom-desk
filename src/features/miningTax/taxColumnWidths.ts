import { widthTierClass, type WidthTiers } from './columnWidthTier';

export const MAX_ORE_ICONS = 5;

export interface TaxColumnWidths {
  character: string;
  date: string;
  system: string;
  ore: string;
  status: string;
}

const ORE_TIERS: WidthTiers = [
  [1, 'sm:w-14'],
  [2, 'sm:w-16'],
  [3, 'sm:w-20'],
  [4, 'sm:w-24'],
];

const SYSTEM_TIERS: WidthTiers = [
  [5, 'sm:w-24'],
  [8, 'sm:w-28'],
  [10, 'sm:w-32'],
  [14, 'sm:w-36'],
  [16, 'sm:w-40'],
];

const TIGHT_SYSTEM_TIERS = SYSTEM_TIERS.slice(0, 2);

export function systemColumnWidthClass(names: readonly string[], tight = false): string {
  const longest = Math.max(0, ...names.map((name) => name.length));
  return tight
    ? widthTierClass(longest, TIGHT_SYSTEM_TIERS, 'sm:w-32')
    : widthTierClass(longest, SYSTEM_TIERS, 'sm:w-44');
}

export function oreColumnWidthClass(iconCounts: readonly number[]): string {
  return widthTierClass(Math.max(0, ...iconCounts), ORE_TIERS, 'sm:w-28');
}

export function dateColumnWidthClass(hasRange: boolean): string {
  return hasRange ? 'sm:w-36' : 'sm:w-28';
}
