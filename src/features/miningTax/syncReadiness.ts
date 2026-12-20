import { isSyncConfigured } from '@/app/syncStatus';
import { db } from '@/db';
import { isCurrent } from '@/sync/freshness';
import { pullCursorKey } from '@/sync/localBookkeeping';
import { MINING_TAX_ASSIGNMENTS, MINING_TAX_PAYMENT_LINKS, PAYEES } from '@/sync/syncedCollections';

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
  remoteNames: readonly string[]
): Promise<boolean> {
  if (!isSyncConfigured()) return true;
  const cursors = await db.settings.bulkGet(
    characterIds.flatMap((id) => remoteNames.map((name) => pullCursorKey(id, name)))
  );
  return cursors.every((c) => c !== undefined);
}
