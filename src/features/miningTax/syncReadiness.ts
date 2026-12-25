import { isSyncConfigured } from '@/app/syncStatus';
import { db } from '@/db';
import { isCurrent } from '@/sync/freshness';
import { pullCursorKey } from '@/sync/localBookkeeping';
import { collectionsOff } from '@/sync/syncChoice';
import { readSyncChoice } from '@/sync/syncChoiceStore';
import {
  MINING_TAX_ASSIGNMENTS,
  MINING_TAX_PAYMENT_LINKS,
  PAYEES,
  type SyncedCollectionName,
} from '@/sync/syncedCollections';

export const REWRITE_COLLECTIONS = [
  MINING_TAX_ASSIGNMENTS.remoteName,
  MINING_TAX_PAYMENT_LINKS.remoteName,
  PAYEES.remoteName,
];

export function safeToRewrite(characterId: number): boolean {
  return !isSyncConfigured() || isCurrent(characterId, REWRITE_COLLECTIONS);
}

export async function collectionsPulled(
  characterIds: readonly number[],
  remoteNames: readonly SyncedCollectionName[]
): Promise<boolean> {
  if (!isSyncConfigured()) return true;
  const off = collectionsOff(await readSyncChoice());
  const awaited = remoteNames.filter((name) => !off.has(name));
  const cursors = await db.settings.bulkGet(
    characterIds.flatMap((id) => awaited.map((name) => pullCursorKey(id, name)))
  );
  return cursors.every((c) => c !== undefined);
}
