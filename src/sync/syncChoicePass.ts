import { collection, doc, setDoc } from 'firebase/firestore/lite';
import { db } from '@/db';
import type { SyncContext } from './collectionSync';
import { choiceAppliedKey, clearSeenSyncMarker, pullCursorKey } from './localBookkeeping';
import { deleteRemoteCollections } from './remoteCollections';
import {
  SYNC_CHOICE_FIELD,
  collectionsOf,
  groupChoice,
  sameSyncChoice,
  unappliedGroups,
  type RemoteSyncChoice,
  type SyncChoice,
  type SyncGroup,
} from './syncChoice';
import {
  adoptRemoteChoice,
  readAppliedChoice,
  readSyncChoice,
  restampGroups,
} from './syncChoiceStore';
import { readRemoteAccount } from './syncMarker';
import { NOTIFICATION_FEED } from './syncedCollections';

async function reconcileSyncChoice(
  ctx: SyncContext,
  stored: RemoteSyncChoice | null
): Promise<SyncChoice> {
  const remote = stored?.ownerHash === ctx.ownerHash ? stored.groups : {};
  const merged = await adoptRemoteChoice(remote);
  if (!sameSyncChoice(remote, merged)) {
    await setDoc(
      doc(collection(ctx.firestore, 'characters'), ctx.uid),
      { [SYNC_CHOICE_FIELD]: { ownerHash: ctx.ownerHash, groups: merged } },
      { mergeFields: [SYNC_CHOICE_FIELD] }
    );
  }
  return merged;
}

async function forgetFeedUploads(characterId: number): Promise<void> {
  await db.notificationFeed
    .where('characterId')
    .equals(characterId)
    .modify((row) => {
      delete row.syncedAt;
    });
}

async function applySyncChoice(ctx: SyncContext, choice: SyncChoice): Promise<SyncGroup[]> {
  const { characterId } = ctx;
  let applied = await readAppliedChoice(characterId);
  const changed = unappliedGroups(applied, choice);
  if (changed.length === 0) return [];
  await clearSeenSyncMarker(characterId);
  for (const group of changed) {
    const entry = groupChoice(choice, group);
    const names = collectionsOf(group);
    if (entry.off) await deleteRemoteCollections(ctx.firestore, ctx.uid, names);
    else if (names.includes(NOTIFICATION_FEED.remoteName)) await forgetFeedUploads(characterId);
    await db.settings.bulkDelete(names.map((name) => pullCursorKey(characterId, name)));
    applied = { ...applied, [group]: entry };
    await db.settings.put({ key: choiceAppliedKey(characterId), value: applied });
  }
  return changed;
}

export async function settleSyncChoice(
  ctx: SyncContext,
  stored: RemoteSyncChoice | null
): Promise<{ choice: SyncChoice; changed: boolean }> {
  const choice = await reconcileSyncChoice(ctx, stored);
  const changed = await applySyncChoice(ctx, choice);
  const deleted = changed.filter((group) => groupChoice(choice, group).off);
  if (deleted.length === 0) return { choice, changed: changed.length > 0 };
  const latest = (await readRemoteAccount(ctx.firestore, ctx.uid)).choice;
  await adoptRemoteChoice(latest?.ownerHash === ctx.ownerHash ? latest.groups : {});
  const now = await readSyncChoice();
  const reopened = deleted.filter((group) => !groupChoice(now, group).off);
  if (reopened.length === 0) return { choice, changed: true };
  await restampGroups(reopened);
  return settleSyncChoice(ctx, latest);
}
