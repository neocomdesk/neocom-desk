import { MINUTE_MS } from '@/lib/age';
import type { SyncedCollectionName } from './syncedCollections';

export const CURRENT_WINDOW_MS = 30 * MINUTE_MS;

const confirmedAt = new Map<string, number>();
const listeners = new Set<() => void>();
const keyOf = (characterId: number, name: SyncedCollectionName) => `${characterId}:${name}`;

export function markCurrent(
  characterId: number,
  names: readonly SyncedCollectionName[],
  at = Date.now()
): void {
  for (const name of names) confirmedAt.set(keyOf(characterId, name), at);
  for (const listener of listeners) listener();
}

export function isCurrent(
  characterId: number,
  names: readonly SyncedCollectionName[],
  now = Date.now()
): boolean {
  return names.every((name) => {
    const at = confirmedAt.get(keyOf(characterId, name));
    return at !== undefined && now - at <= CURRENT_WINDOW_MS;
  });
}

export function subscribeCurrent(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function resetCurrent(): void {
  confirmedAt.clear();
}
