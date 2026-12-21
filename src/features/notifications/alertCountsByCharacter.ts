import { useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { NotificationFeedRecord } from '@/db';
import { readFeed } from './feed';
import { visibleFeedEntries } from './feedSelection';
import {
  hydrateNotificationPreferences,
  isFeedChannelEnabled,
  useNotificationPreferences,
} from './preferences';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { useSnoozeStore, withoutSnoozed } from './snooze';
import { useTicker } from '@/lib/ticker';
import { MINUTE_MS } from '@/lib/age';

export function alertCountsByCharacter(
  entries: readonly NotificationFeedRecord[]
): Map<number, number> {
  const counts = new Map<number, number>();
  for (const entry of entries) {
    counts.set(entry.characterId, (counts.get(entry.characterId) ?? 0) + 1);
  }
  return counts;
}

export function useAlertCountsByCharacter(): Map<number, number> {
  const prefs = useNotificationPreferences((state) => state.value);

  const snoozed = useSnoozeStore((state) => state.value);
  const now = useTicker(MINUTE_MS);
  useHydratedStore(useSnoozeStore);

  useEffect(() => {
    void hydrateNotificationPreferences();
  }, []);

  const entries = useLiveQuery(() => readFeed(), [], []);
  if (!prefs.masterEnabled || !isFeedChannelEnabled(prefs)) return new Map();
  return alertCountsByCharacter(withoutSnoozed(visibleFeedEntries(entries, prefs), snoozed, now));
}
