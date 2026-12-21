import type { NotificationFeedRecord } from '@/db';
import { useVisibleAlertEntries } from './useUnreadAlertCount';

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
  return alertCountsByCharacter(useVisibleAlertEntries());
}
