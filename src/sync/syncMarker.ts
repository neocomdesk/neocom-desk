import { doc, getDoc, increment, setDoc, type Firestore } from 'firebase/firestore/lite';
import { isPlainRecord } from '@/engine/guards';
import type { SeenSyncMarker } from './localBookkeeping';
import { SYNC_CHOICE_FIELD, parseSyncChoice, type RemoteSyncChoice } from './syncChoice';
import { HOUR_MS } from '@/lib/age';

export const SYNC_MARKER_FIELD = 'syncVersion';

export const SAFETY_RECONCILE_INTERVAL_MS = 3 * HOUR_MS;

export interface RemoteAccount {
  marker: number | null;
  choice: RemoteSyncChoice | null;
}

export async function readRemoteAccount(firestore: Firestore, uid: string): Promise<RemoteAccount> {
  const snapshot = await getDoc(doc(firestore, 'characters', uid));
  const data: Record<string, unknown> = snapshot.exists() ? snapshot.data() : {};
  const marker = data[SYNC_MARKER_FIELD];
  const choice = data[SYNC_CHOICE_FIELD];
  return {
    marker: typeof marker === 'number' ? marker : null,
    choice:
      isPlainRecord(choice) && typeof choice.ownerHash === 'string'
        ? { ownerHash: choice.ownerHash, groups: parseSyncChoice(choice.groups) }
        : null,
  };
}

export async function bumpRemoteMarker(
  firestore: Firestore,
  uid: string,
  by: 0 | 1
): Promise<void> {
  await setDoc(
    doc(firestore, 'characters', uid),
    { [SYNC_MARKER_FIELD]: increment(by) },
    { merge: true }
  );
}

export function canSkipPass(
  seen: SeenSyncMarker | undefined,
  remote: number | null,
  now: number
): boolean {
  return (
    seen !== undefined &&
    remote !== null &&
    remote === seen.version &&
    now - seen.fullAt < SAFETY_RECONCILE_INTERVAL_MS
  );
}
