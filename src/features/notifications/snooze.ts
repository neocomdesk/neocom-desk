import { localMidnight, nextLocalDay } from '@/engine/localDay';
import { HOUR_MS } from '@/lib/age';
import { createLocalSetting } from '@/lib/useLocalSetting';
import type { NotificationFeedRecord } from '@/db';

export const SNOOZE_MS = HOUR_MS;

const TOMORROW_HOUR = 9;

export type SnoozeMap = Readonly<Record<string, number>>;

const entryKey = (id: string) => `entry:${id}`;

export function tomorrowMorning(now: number): number {
  const at = new Date(nextLocalDay(localMidnight(now)));
  at.setHours(TOMORROW_HOUR, 0, 0, 0);
  return at.getTime();
}

export type SnoozeChoice = 'hour' | 'tomorrow';

export function snoozeUntil(choice: SnoozeChoice, now: number = Date.now()): number {
  return choice === 'hour' ? now + SNOOZE_MS : tomorrowMorning(now);
}

export function snoozeEntries(map: SnoozeMap, ids: readonly string[], until: number): SnoozeMap {
  return { ...map, ...Object.fromEntries(ids.map((id) => [entryKey(id), until])) };
}

export function pruneExpired(map: SnoozeMap, now: number): SnoozeMap {
  return Object.fromEntries(Object.entries(map).filter(([, until]) => now < until));
}

export function withoutSnoozed<T extends Pick<NotificationFeedRecord, 'id'>>(
  entries: readonly T[],
  map: SnoozeMap,
  now: number
): T[] {
  return entries.filter((entry) => {
    const until = map[entryKey(entry.id)];
    return until === undefined || now >= until;
  });
}

export function parseSnoozeMap(raw: unknown): SnoozeMap | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  return Object.fromEntries(
    Object.entries(raw).filter(
      (pair): pair is [string, number] => typeof pair[1] === 'number' && Number.isFinite(pair[1])
    )
  );
}

export const SNOOZE_SETTING_KEY = 'notifications.snoozedGroups';

export const useSnoozeStore = createLocalSetting<SnoozeMap>({
  key: SNOOZE_SETTING_KEY,
  defaultValue: {},
  parse: parseSnoozeMap,
});
