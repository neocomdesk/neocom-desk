import { collection, doc, setDoc } from 'firebase/firestore/lite';
import { db } from '@/db';
import type { SyncContext } from './collectionSync';
import {
  choiceAppliedKey,
  clearSeenSyncMarker,
  pullCursorKey,
  writePullCursor,
} from './localBookkeeping';
import { deleteRemoteCollections } from './remoteCollections';
import {
  SYNC_CHOICE_FIELD,
  SYNC_GROUPS,
  collectionsOf,
  groupChoice,
  sameEntry,
  sameSyncChoice,
  type RemoteSyncChoice,
  type SyncChoice,
} from './syncChoice';
import { adoptRemoteChoice, readAppliedChoice } from './syncChoiceStore';
import { NOTIFICATION_FEED } from './syncedCollections';

export async function reconcileSyncChoice(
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

export async function applySyncChoice(ctx: SyncContext, choice: SyncChoice): Promise<boolean> {
  const { characterId } = ctx;
  let applied = await readAppliedChoice(characterId);
  const changed = SYNC_GROUPS.filter(
    (group) => !sameEntry(applied[group], groupChoice(choice, group))
  );
  if (changed.length === 0) return false;
  await clearSeenSyncMarker(characterId);
  for (const group of changed) {
    const entry = groupChoice(choice, group);
    const names = collectionsOf(group);
    if (entry.off) await deleteRemoteCollections(ctx.firestore, ctx.uid, names);
    if (names.includes(NOTIFICATION_FEED.remoteName)) await forgetFeedUploads(characterId);
    for (const name of names) {
      const cursor = pullCursorKey(characterId, name);
      if (entry.off) await writePullCursor(cursor, { high: 0, fullAt: ctx.now });
      else await db.settings.delete(cursor);
    }
    applied = { ...applied, [group]: entry };
    await db.settings.put({ key: choiceAppliedKey(characterId), value: applied });
  }
  return true;
}
