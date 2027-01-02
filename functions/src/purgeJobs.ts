import { warn as logWarn } from 'firebase-functions/logger';
import { firestore } from './firestore.js';
import { characterIdForUid } from './verifyEveToken.js';
import { deleteAlertGrant as deleteAlertGrantFor, type AlertGrantDeps } from './alertGrant.js';
import { deleteCorpKillmailGrantsHeldBy, type CorpKillmailDeps } from './corpKillmailGrant.js';
import { deleteCorpSyncGrantsHeldBy, type CorpSyncDeps } from './corpSyncGrant.js';
import { purgeCharacterCommunities } from './communitiesStore.js';
import { removePersonalData } from './discordPersonalLink.js';
import { purgeOwnFleetOps } from './fleetOpsStore.js';
import { deletePlayerIfUnchanged, unlinkPlayerCharacter, type PlayerDoc } from './playerLayer.js';
import { PLAYERS_COLLECTION, firestorePlayerLayerStore } from './playerLayerStore.js';
import { playerListUseOf } from './playerListUse.js';
import type { AffiliationLookup } from './sharedPopsEsi.js';
import { DAY_MS } from './timeConstants.js';
import {
  FEED_PURGE_BATCH_SIZE,
  FEED_PURGE_MAX_PASSES,
  NOTIFICATION_FEED_COLLECTION,
  feedPurgeCutoff,
} from './purgeFeed.js';
import {
  LAST_SYNCED_FIELD,
  STALE_ACCOUNT_BATCH_SIZE,
  STALE_ACCOUNT_READ_PAGE_SIZE,
  STALE_ACCOUNT_MAX_PASSES,
  decideAccountAction,
  isFullScanDay,
  lastSyncedAtOf,
  staleAccountCutoff,
} from './purgeStaleAccounts.js';
import { isMissingIndex, pages } from './indexedSweep.js';

export async function runPurgeNotificationFeed(): Promise<void> {
  const db = firestore();
  const cutoff = feedPurgeCutoff(Date.now());

  let deleted = 0;
  for (let pass = 0; pass < FEED_PURGE_MAX_PASSES; pass += 1) {
    const snapshot = await db
      .collectionGroup(NOTIFICATION_FEED_COLLECTION)
      .where('firedAt', '<', cutoff)
      .limit(FEED_PURGE_BATCH_SIZE)
      .get();
    if (snapshot.empty) return;

    const batch = db.batch();
    for (const doc of snapshot.docs) batch.delete(doc.ref);
    await batch.commit();
    deleted += snapshot.size;

    if (snapshot.size < FEED_PURGE_BATCH_SIZE) return;
  }

  logWarn('Notification Feed purge: pass limit reached, backlog continues next run', {
    cutoff,
    deleted,
  });
}

export interface StaleAccountPurgeDeps {
  alertGrantDeps: () => AlertGrantDeps;
  corpSyncDeps: () => CorpSyncDeps;
  corpKillmailDeps: () => CorpKillmailDeps;
}

async function staleAccountRefs(
  db: FirebaseFirestore.Firestore,
  now: number
): Promise<FirebaseFirestore.DocumentReference[]> {
  const characters = db.collection('characters');
  if (!isFullScanDay(now)) {
    try {
      const stale = await characters
        .where(LAST_SYNCED_FIELD, '<', staleAccountCutoff(now))
        .select(LAST_SYNCED_FIELD)
        .get();
      return stale.docs
        .filter((doc) => decideAccountAction(lastSyncedAtOf(doc.data()), now) === 'purge')
        .map((doc) => doc.ref);
    } catch (err) {
      if (!isMissingIndex(err)) throw err;
      logWarn('Stale account purge: heartbeat index missing, using the full scan');
    }
  }

  const all = await characters.listDocuments();
  const snaps = new Map<string, FirebaseFirestore.DocumentSnapshot>();
  for (let i = 0; i < all.length; i += STALE_ACCOUNT_READ_PAGE_SIZE) {
    const page = all.slice(i, i + STALE_ACCOUNT_READ_PAGE_SIZE);
    for (const snap of await db.getAll(...page, { fieldMask: [LAST_SYNCED_FIELD] })) {
      snaps.set(snap.ref.path, snap);
    }
  }
  const refs: FirebaseFirestore.DocumentReference[] = [];
  for (const ref of all) {
    const action = decideAccountAction(lastSyncedAtOf(snaps.get(ref.path)?.data()), now);
    if (action === 'seed') await ref.set({ [LAST_SYNCED_FIELD]: now }, { merge: true });
    if (action === 'purge') refs.push(ref);
  }
  return refs;
}

export async function runPurgeStaleAccounts({
  alertGrantDeps,
  corpSyncDeps,
  corpKillmailDeps,
}: StaleAccountPurgeDeps): Promise<void> {
  const db = firestore();
  const now = Date.now();
  let passes = 0;
  let purged = 0;

  const refs = await staleAccountRefs(db, now);
  for (const ref of refs) {
    try {
      await purgeCharacterCommunities(db, ref.id);
    } catch (err) {
      logWarn('Stale account purge: Community cleanup failed, will retry', {
        uid: ref.id,
        error: err instanceof Error ? err.message : err,
      });
      continue;
    }

    try {
      const characterId = characterIdForUid(ref.id);
      if (characterId !== undefined) await deleteAlertGrantFor(alertGrantDeps(), characterId);
    } catch (err) {
      logWarn('Stale account purge: Alerts Grant cleanup failed, will retry', {
        uid: ref.id,
        error: err instanceof Error ? err.name : 'unknown',
      });
      continue;
    }

    try {
      const characterId = characterIdForUid(ref.id);
      if (characterId !== undefined) {
        await deleteCorpSyncGrantsHeldBy(corpSyncDeps(), characterId);
        await deleteCorpKillmailGrantsHeldBy(corpKillmailDeps(), characterId);
      }
    } catch (err) {
      logWarn('Stale account purge: Corporation grant cleanup failed, will retry', {
        uid: ref.id,
        error: err instanceof Error ? err.name : 'unknown',
      });
      continue;
    }

    try {
      const characterId = characterIdForUid(ref.id);
      if (characterId !== undefined) {
        await unlinkPlayerCharacter(
          { store: firestorePlayerLayerStore(db), now: () => Date.now() },
          characterId,
          null
        );
      }
    } catch (err) {
      logWarn('Stale account purge: Player link cleanup failed, will retry', {
        uid: ref.id,
        error: err instanceof Error ? err.name : 'unknown',
      });
      continue;
    }

    try {
      const characterId = characterIdForUid(ref.id);
      if (characterId !== undefined) await removePersonalData(db, characterId);
    } catch (err) {
      logWarn('Stale account purge: Discord Link cleanup failed, will retry', {
        uid: ref.id,
        error: err instanceof Error ? err.name : 'unknown',
      });
      continue;
    }

    try {
      await purgeOwnFleetOps(db, ref.id, Date.now());
    } catch (err) {
      logWarn('Stale account purge: Fleet Op cleanup failed, will retry', {
        uid: ref.id,
        error: err instanceof Error ? err.name : 'unknown',
      });
      continue;
    }

    for (const sub of await ref.listCollections()) {
      for (;;) {
        if (passes >= STALE_ACCOUNT_MAX_PASSES) {
          logWarn('Stale account purge: pass limit reached, backlog continues next run', {
            purged,
          });
          return;
        }
        const page = await sub.limit(STALE_ACCOUNT_BATCH_SIZE).get();
        if (page.empty) break;
        passes += 1;
        const batch = db.batch();
        for (const doc of page.docs) batch.delete(doc.ref);
        await batch.commit();
      }
    }
    await ref.delete();
    purged += 1;
  }
}

export const PLAYER_LIST_PAGE_SIZE = 100;
export const PLAYER_LIST_MAX_FAILURES = 20;

export async function runPurgeUnusedPlayerLists(
  db: FirebaseFirestore.Firestore,
  affiliations: AffiliationLookup,
  now: number
): Promise<{ deleted: number; failed: number }> {
  const store = firestorePlayerLayerStore(db);
  const unused = async (characterIds: readonly number[]) => {
    const use = await playerListUseOf({ db, affiliations }, characterIds);
    return (list: PlayerDoc) => list.characterIds.every((id) => use.get(id) === 'unused');
  };
  const newest = new Date(now - DAY_MS).toISOString();
  let deleted = 0;
  let failed = 0;
  for await (const docs of pages(
    db.collection(PLAYERS_COLLECTION),
    '__name__',
    PLAYER_LIST_PAGE_SIZE
  )) {
    const lists = docs.map((doc) => doc.data() as PlayerDoc).filter((p) => p.updatedAt < newest);
    const maybeUnused = await unused(lists.flatMap((p) => p.characterIds)).catch(() => () => true);
    for (const list of lists.filter(maybeUnused)) {
      try {
        if (!(await unused(list.characterIds))(list)) continue;
        if (await deletePlayerIfUnchanged(store, list)) deleted += 1;
      } catch (err) {
        failed += 1;
        logWarn('Unused Player list purge: a list failed, will retry', {
          error: err instanceof Error ? err.name : 'unknown',
        });
        if (failed >= PLAYER_LIST_MAX_FAILURES)
          throw new Error('Unused Player list purge: too many lists failed', { cause: err });
      }
    }
  }
  return { deleted, failed };
}
