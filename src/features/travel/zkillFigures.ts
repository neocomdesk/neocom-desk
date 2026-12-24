import type { TFunction } from 'i18next';
import type { PilotStats } from '@/lib/zkillboard';

export function killerRatio(s: Pick<PilotStats, 'kills' | 'losses'>): number | null {
  const total = s.kills + s.losses;
  if (total === 0) return null;
  const share = Math.round((s.kills / total) * 100);
  if (s.kills > 0 && s.losses > 0) return Math.min(99, Math.max(1, share));
  return share;
}

export function gangText(t: TFunction, gangRatio: number): string {
  const share = Math.round(gangRatio);
  if (share > 50) return t('travel.pilot.gangShare', { value: share });
  if (share < 50) return t('travel.pilot.soloShare', { value: 100 - share });
  return t('travel.pilot.evenShare');
}
