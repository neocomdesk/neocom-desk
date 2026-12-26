import { formatDistanceKm } from '@/engine/pilotList/formatDistanceKm';
import { nearLabel } from '@/engine/pilotList/scanSystem';
import { DAY_MS, HOUR_MS, MINUTE_MS, formatAge } from '@/lib/age';
import type { Translate } from '@/lib/translate';

export const R = 'travel.pilot.report.';

export type Audience = 'own' | 'public' | 'shared';

export const voiceOf = (audience: Audience) => (audience === 'shared' ? 'shared' : undefined);

export function pasteAge(ms: number, t: Translate): string {
  if (ms < MINUTE_MS) {
    return t(`${R}age.seconds`, { count: Math.max(5, Math.floor(ms / 1000)) });
  }
  if (ms < HOUR_MS) return t(`${R}age.minutes`, { count: Math.floor(ms / MINUTE_MS) });
  return t(`${R}age.hours`, { count: Math.floor(ms / HOUR_MS) });
}

export const killAge = (nowMs: number, timeMs: number, byDay: boolean, t: Translate) =>
  formatAge(byDay ? Math.max(nowMs - timeMs, DAY_MS) : nowMs - timeMs, t);

export function rangeText(minKm: number | null, maxKm: number | null): string | null {
  if (minKm === null || maxKm === null) return null;
  const from = formatDistanceKm(minKm);
  const to = formatDistanceKm(maxKm);
  if (from === to) return from;
  const unit = to.slice(to.lastIndexOf(' '));
  return `${from.endsWith(unit) ? from.slice(0, -unit.length) : from}–${to}`;
}

export const nearPlace = (system: string, near: { name: string }) =>
  `${system} ${nearLabel(near.name)}`;

export function listText(items: readonly string[], language: string): string {
  return new Intl.ListFormat(language, { type: 'conjunction' }).format(items);
}
