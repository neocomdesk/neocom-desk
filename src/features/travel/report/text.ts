import { nearLabel } from '@/engine/pilotList/scanSystem';
import { DAY_MS, HOUR_MS, MINUTE_MS, formatAge } from '@/lib/age';
import type { Translate } from '@/lib/translate';

export const REPORT = 'travel.pilot.report.';

export type Audience = 'own' | 'public' | 'shared';

export const voiceOf = (audience: Audience) => (audience === 'shared' ? 'shared' : undefined);

export function pasteAge(ms: number, t: Translate): string {
  if (ms < MINUTE_MS) {
    return t(`${REPORT}age.seconds`, { count: Math.max(5, Math.floor(ms / 1000)) });
  }
  if (ms < HOUR_MS) return t(`${REPORT}age.minutes`, { count: Math.floor(ms / MINUTE_MS) });
  return t(`${REPORT}age.hours`, { count: Math.floor(ms / HOUR_MS) });
}

export const killAge = (nowMs: number, timeMs: number, byDay: boolean, t: Translate) =>
  formatAge(byDay ? Math.max(nowMs - timeMs, DAY_MS) : nowMs - timeMs, t);

export const nearPlace = (system: string, near: { name: string }) =>
  `${system} ${nearLabel(near.name)}`;
