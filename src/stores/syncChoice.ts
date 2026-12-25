import { useLiveQuery } from 'dexie-react-hooks';
import type { SyncChoice } from '@/sync/syncChoice';
import { readSyncChoice } from '@/sync/syncChoiceStore';

export function useSyncChoice(): SyncChoice | undefined {
  return useLiveQuery(readSyncChoice);
}

export const useAllSyncOff = (): boolean => useSyncChoice()?.all?.off ?? false;
